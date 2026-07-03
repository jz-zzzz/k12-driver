package chatgpt

import (
	"crypto/rand"
	"fmt"
)

const (
	BrowserUA       = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
	CodexUA         = "codex_cli_rs/0.20.0"
	CodexOriginator = "codex_cli_rs"
	CodexVersion    = "0.20.0"
)

func RandomDeviceID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}
