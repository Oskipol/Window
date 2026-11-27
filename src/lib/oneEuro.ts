// Filtr "One Euro": wygładza drgania, gdy obiekt stoi, a przy szybkim ruchu reaguje bez opóźnienia.
// Im wolniej się ruszasz, tym mocniej filtruje (Casiez i in., 2012).

class LowPass {
  y: number | null = null;
  filter(x: number, a: number) {
    this.y = this.y === null ? x : a * x + (1 - a) * this.y;
    return this.y;
  }
}

const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

export class OneEuro {
  private x = new LowPass();
  private dx = new LowPass();
  private last: number | null = null;

  // minCutoff: wygładzanie w bezruchu (mniej = gładziej), beta: jak szybko filtr "puszcza" przy ruchu
  minCutoff = 1;
  beta = 0.05;
  dCutoff = 1;

  filter(value: number, t: number) {
    const dt = this.last === null ? 1 / 60 : Math.max(t - this.last, 1e-3);
    this.last = t;
    const prev = this.x.y ?? value;
    const speed = this.dx.filter((value - prev) / dt, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(speed);
    return this.x.filter(value, alpha(cutoff, dt));
  }
}