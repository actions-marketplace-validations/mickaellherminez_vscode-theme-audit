// A comment, then declarations and uses
import { join } from 'node:path';

/** Documentation */
class Shape {
  name = 'shape';
}

class Circle extends Shape {
  constructor(private radius: number) { super(); }
  area(): number { return 3.14 * this.radius; }
}

const limit = 42;
let total = 7;

function scale(value: number, size: string): number {
  if (size === 'large') {
    return value * 2;
  }
  return value;
}

function grow(shape: Circle): number {
  return shape.area();
}

if (total > limit) {
  total = scale(limit, 'small');
} else {
  for (const step of [1, 2]) total += step;
}
const circle = new Circle(2);
circle.area();
console.log(join('a', `b ${total}`), grow(circle));
