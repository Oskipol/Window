import * as THREE from "three";
import { dyno, type SplatMesh } from "@sparkjsdev/spark";

// Parametry wyglądu pogody dla sceny ze zdjęcia
export type GradeParams = {
  outLight: number; // jasność tego, co za oknem
  inLight: number; // jasność pokoju (parapet, rama, ściany)
  desat: number; // 0..1, odbarwienie widoku za oknem (pochmurno)
  sky: number; // 0..1, ile nieba zamienić na szare chmury
  fog: number; // gęstość mgły (na jednostkę głębokości zdjęcia)
  night: number; // 0..1, noc (niebo i mgła ciemnieją i robią się niebieskawe)
};

// Zmienia kolor każdej plamki splata zależnie od jej głębokości na zdjęciu:
// blisko = pokój, dalej = na zewnątrz, bardzo daleko = niebo.
// Działa na karcie graficznej (modyfikator Sparka), więc nie kosztuje dużo.
export class WeatherGrade {
  private outside: dyno.DynoFloat;
  private skyStart: dyno.DynoFloat;
  private outLight = new dyno.DynoFloat({ value: 1 });
  private inLight = new dyno.DynoFloat({ value: 1 });
  private desat = new dyno.DynoFloat({ value: 0 });
  private sky = new dyno.DynoFloat({ value: 0 });
  private fog = new dyno.DynoFloat({ value: 0 });
  private night = new dyno.DynoFloat({ value: 0 });
  private skyColor = new dyno.DynoVec3({ value: new THREE.Vector3(0.62, 0.64, 0.68) });
  private fogColor = new dyno.DynoVec3({ value: new THREE.Vector3(0.72, 0.74, 0.77) });
  private last = "";

  modifier;

  // outside: od jakiej głębokości zaczyna się "na zewnątrz"; skyStart: od jakiej to już niebo
  // hideBelow: plamki bliżej niż to są ukrywane (pokój zastępuje model 3D); 0 = nic nie ukrywamy
  constructor(outside: number, skyStart: number, hideBelow = 0) {
    this.outside = new dyno.DynoFloat({ value: outside });
    this.skyStart = new dyno.DynoFloat({ value: skyStart });
    const c = <T extends "float" | "vec3">(type: T, v: number | THREE.Vector3) =>
      dyno.dynoConst(type, v as never);

    this.modifier = dyno.dynoBlock({ gsplat: dyno.Gsplat }, { gsplat: dyno.Gsplat }, ({ gsplat }) => {
      const { center, rgb, scales, opacity } = dyno.splitGsplat(gsplat!).outputs;
      const z = dyno.split(center).outputs.z; // głębokość w układzie zdjęcia

      // największy rozmiar plamki (rozciągnięte plamki na krawędziach są długie)
      const sc = dyno.split(scales).outputs;
      const maxScale = dyno.max(sc.x, dyno.max(sc.y, sc.z));
      // głębokość dla mgły: plamka liczy się tak, jakby była dalej o swój rozmiar
      const zFog = dyno.add(z, dyno.mul(maxScale, c("float", 2.5)));

      // 0 = w pokoju, 1 = na zewnątrz (z miękkim przejściem)
      const wOut = dyno.smoothstep(this.outside, dyno.mul(this.outside, c("float", 1.3)), z);
      // 0 = bliżej, 1 = niebo / bardzo daleko
      const wSky = dyno.smoothstep(dyno.mul(this.skyStart, c("float", 0.9)), this.skyStart, z);

      // pochmurno: odbarwiamy widok za oknem
      const lum = dyno.dot(rgb, c("vec3", new THREE.Vector3(0.299, 0.587, 0.114)));
      const gray = dyno.mul(c("vec3", new THREE.Vector3(1, 1, 1)), lum);
      // w pokoju połowę słabiej (tam pada światło z zewnątrz, więc też jest bardziej szaro)
      const desatW = dyno.mix(c("float", 0.5), c("float", 1), wOut);
      const col1 = dyno.mix(rgb, gray, dyno.mul(this.desat, desatW));
      // noc: kolory gasną i robią się niebieskie (tak widzi oko po ciemku)
      const nightCol = dyno.mul(c("vec3", new THREE.Vector3(0.6, 0.75, 1.0)), lum);
      const col1n = dyno.mix(col1, nightCol, dyno.mul(this.night, c("float", 0.65)));

      // niebo zamienia się w szare chmury (zostaje trochę faktury z jasności)
      const cloud = dyno.mul(this.skyColor, dyno.add(c("float", 0.55), dyno.mul(lum, c("float", 0.6))));
      const col2 = dyno.mix(col1n, cloud, dyno.mul(this.sky, wSky));

      // jasność: osobno w pokoju i na zewnątrz
      // noc: przyciemniamy średnie tony mocniej niż jasne (kontrast jak w nocy)
      const col2n = dyno.mix(col2, dyno.mul(col2, col2), dyno.mul(this.night, c("float", 0.5)));
      const light = dyno.mix(this.inLight, this.outLight, wOut);
      const col3 = dyno.mul(col2n, light);

      // mgła: im dalej, tym gęstsza, liczona od zFog; max 88%, żeby nie było płaskiej bieli
      const fogRaw = dyno.sub(c("float", 1), dyno.exp(dyno.mul(dyno.mul(this.fog, zFog), c("float", -1))));
      const fogAmt = dyno.mul(dyno.mul(fogRaw, c("float", 0.88)), wOut);
      const col4 = dyno.mix(col3, dyno.mul(this.fogColor, this.outLight), fogAmt);

      if (hideBelow <= 0) return { gsplat: dyno.combineGsplat({ gsplat, rgb: col4 }) };
      // pokój jest modelem 3D: ukrywamy plamki pokoju (bliżej niż hideBelow)
      // i mocno rozciągnięte plamki (to one robiły "gumowe" smugi przy krawędziach)
      const keepNear = dyno.smoothstep(c("float", hideBelow), c("float", hideBelow * 1.05), z);
      const stretch = dyno.div(maxScale, z); // jak duża jest plamka widziana z aparatu
            const keepSmall = dyno.sub(c("float", 1), dyno.smoothstep(c("float", 0.12), c("float", 0.2), stretch));
      const op = dyno.mul(opacity, dyno.mul(keepNear, keepSmall));
      return { gsplat: dyno.combineGsplat({ gsplat, rgb: col4, opacity: op }) };
    });
  }

  // ustawia parametry; zwraca true, jeśli coś się zmieniło (trzeba przeliczyć splat)
  set(p: GradeParams) {
    const key = [p.outLight, p.inLight, p.desat, p.sky, p.fog, p.night].map((v) => v.toFixed(3)).join();
    if (key === this.last) return false;
    this.last = key;
    this.outLight.value = p.outLight;
    this.inLight.value = p.inLight;
    this.desat.value = p.desat;
    this.sky.value = p.sky;
    this.fog.value = p.fog;
    // w nocy chmury i mgła są ciemne i lekko niebieskie
    const n = p.night;
    this.night.value = n;
    this.skyColor.value.set(0.62 - 0.5 * n, 0.64 - 0.5 * n, 0.68 - 0.42 * n);
    this.fogColor.value.set(0.72 - 0.55 * n, 0.74 - 0.55 * n, 0.77 - 0.47 * n);
    return true;
  }

  attach(splat: SplatMesh) {
    splat.objectModifier = this.modifier;
    splat.updateGenerator?.();
  }
}
