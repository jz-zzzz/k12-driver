package main

import (
	"log"
	"os"

	"k12-driver/internal/web"
)

func main() {
	addr := os.Getenv("K12_DRIVER_ADDR")
	if addr == "" {
		addr = "0.0.0.0:47822"
	}
	log.Printf("[k12-driver] listening on http://%s", addr)
	if err := web.Start(addr); err != nil {
		log.Fatal(err)
	}
}
