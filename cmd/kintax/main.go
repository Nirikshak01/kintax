package main

import (
	"os"

	"github.com/Nirikshak01/kintax/internal/cli"
)

func main() {
	os.Exit(cli.Run(os.Args[1:], os.Stdout, os.Stderr))
}
