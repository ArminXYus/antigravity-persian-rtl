//go:build !windows

package main

import "os"

func enableVirtualTerminal() bool {
	if os.Getenv("NO_COLOR") != "" || os.Getenv("FORCE_COLOR") == "0" {
		return false
	}
	fi, err := os.Stdout.Stat()
	if err != nil || (fi.Mode()&os.ModeCharDevice) == 0 {
		return os.Getenv("FORCE_COLOR") == "1"
	}
	return true
}
