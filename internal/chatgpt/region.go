package chatgpt

import (
	"context"
	"io"
	"net/http"
	"strings"
	"time"
)

type RegionResult struct {
	OK      bool   `json:"ok"`
	Loc     string `json:"loc,omitempty"`
	Colo    string `json:"colo,omitempty"`
	IP      string `json:"ip,omitempty"`
	Blocked bool   `json:"blocked"`
	Error   string `json:"error,omitempty"`
}

func ProbeRegion(ctx context.Context) RegionResult {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.cloudflare.com/cdn-cgi/trace", nil)
	req.Header.Set("User-Agent", BrowserUA)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return RegionResult{OK: false, Error: err.Error()}
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
	vals := map[string]string{}
	for _, line := range strings.Split(string(body), "\n") {
		if k, v, ok := strings.Cut(line, "="); ok {
			vals[strings.TrimSpace(k)] = strings.TrimSpace(v)
		}
	}
	loc := strings.ToUpper(vals["loc"])
	blocked := loc == "HK" || loc == "CN"
	return RegionResult{OK: true, Loc: loc, Colo: vals["colo"], IP: vals["ip"], Blocked: blocked}
}
