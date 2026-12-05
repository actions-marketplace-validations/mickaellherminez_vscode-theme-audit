# A comment, then declarations and uses
from os.path import join


class Shape:
    """Documentation"""
    name = 'shape'


class Circle(Shape):
    def __init__(self, radius):
        self.radius = radius

    def area(self):
        return 3.14 * self.radius


LIMIT = 42
total = 7


def scale(value, size='small'):
    if size == 'large':
        return value * 2
    return value


def grow(shape):
    return shape.area()


if total > LIMIT:
    total = scale(LIMIT)
else:
    for step in [1, 2]:
        total += step

circle = Circle(2)
circle.area()
print(join('a', f'b {total}'), grow(circle))
