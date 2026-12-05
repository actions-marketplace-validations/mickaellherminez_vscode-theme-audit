// Serves the pages of a folder
package main

import (
	"errors"
	"fmt"
	"os"
	"strings"
	"time"
)

const (
	maxPages = 50
	prefix   = "page"
)

var errMissing = errors.New("missing page")

// Store finds a page by its name.
type Store interface {
	Find(name string) (*Page, error)
}

type Page struct {
	Title string
	Size  int64
}

type Folder map[string]*Page

func (f Folder) Find(name string) (*Page, error) {
	page, ok := f[name]
	if !ok {
		return nil, errMissing
	}
	return page, nil
}

func (p *Page) Rename(title string, parts ...string) {
	p.Title = strings.TrimSpace(title) + strings.Join(parts, " and ")
}

func load(names []string) (folder Folder, err error) {
	folder = make(Folder, len(names))
	for index, name := range names {
		if index >= maxPages || !strings.HasPrefix(name, prefix) {
			continue
		}
		folder[name] = &Page{Title: name, Size: 0x10}
	}
	defer fmt.Println("loaded", len(folder)) // at the end
	return folder, nil
}

func watch(store Store, done chan<- bool) {
	wait := 1.5
	for i := 0; i < 3; i++ {
		page, err := store.Find("first")
		switch {
		case errors.Is(err, errMissing):
			fmt.Fprintf(os.Stderr, "try %d\n", i)
		case page != nil:
			page.Rename(`index`)
			break
		default:
			panic(err)
		}
	}
	time.Sleep(time.Duration(wait) * time.Second)
	done <- true
}

func main() {
	done := make(chan bool)
	folder, err := load(os.Args[1:])
	if err == nil {
		go watch(folder, done)
	} else {
		return
	}
	select {
	case <-done:
	case <-time.After(5 * time.Second):
	}
	double := func(n int) int { return n * 2 }
	fmt.Println(double(21))
}
