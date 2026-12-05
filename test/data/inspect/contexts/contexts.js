// A comment, then declarations and uses
import { join } from 'node:path';

/** Documentation */
class Shape {
  name = 'shape';
}

class Circle extends Shape {
  constructor(radius) { super(); this.radius = radius; }
  area() { return 3.14 * this.radius; }
}

const limit = 42;
let total = 7;

function scale(value, size) {
  if (size === 'large') {
    return value * 2;
  }
  return value;
}

function grow(shape) {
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
