// A comment, then declarations and uses
package main

import "fmt"

// Documentation
type Circle struct {
	radius float64
}

func (c Circle) Area() float64 {
	return 3.14 * c.radius
}

const limit = 42

var total = 7

func scale(value int, large bool) int {
	if large {
		return value * 2
	}
	return value
}

func grow(shape Circle) float64 {
	return shape.Area()
}

func main() {
	size := "small"
	if total > limit {
		total = scale(limit, false)
	} else {
		for _, step := range []int{1, 2} {
			total += step
		}
	}
	circle := Circle{radius: 2}
	circle.Area()
	fmt.Println(size, total, grow(circle))
}
