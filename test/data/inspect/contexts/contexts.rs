// A comment, then declarations and uses
use std::fmt::Display;

/// Documentation
struct Circle {
    radius: f64,
}

impl Circle {
    fn area(&self) -> f64 {
        return 3.14 * self.radius;
    }
}

const LIMIT: u32 = 42;

fn scale(value: u32, large: bool) -> u32 {
    if large {
        return value * 2;
    }
    value
}

fn grow(shape: Circle) -> f64 {
    shape.area()
}

fn show(item: impl Display) {
    println!("b {}", item);
}

fn main() {
    let mut total = 7;
    if total > LIMIT {
        total = scale(LIMIT, false);
    } else {
        for step in [1, 2] {
            total += step;
        }
    }
    let circle = Circle { radius: 2.0 };
    circle.area();
    show("small");
    show(total);
    show(grow(circle));
}
