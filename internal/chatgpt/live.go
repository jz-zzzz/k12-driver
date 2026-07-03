package chatgpt

import (
	"regexp"
	"strings"
)

func isCFChallenge(s string) bool {
	lower := strings.ToLower(s)
	return strings.Contains(lower, "_cf_chl_opt") || strings.Contains(lower, "challenge-platform") || strings.Contains(lower, "cloudflare")
}

var wsRe = regexp.MustCompile(`\s+`)

func bodyPreview(s string, n int) string {
	s = wsRe.ReplaceAllString(strings.TrimSpace(s), " ")
	if len([]rune(s)) <= n {
		return s
	}
	r := []rune(s)
	return string(r[:n])
}
