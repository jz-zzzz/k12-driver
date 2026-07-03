package web

import (
	"embed"
	"encoding/json"
	"io/fs"
	"net/http"
	"strings"

	"k12-driver/internal/chatgpt"
)

//go:embed static
var staticFS embed.FS

func Start(addr string) error {
	return http.ListenAndServe(addr, NewMux())
}

func NewMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/probe-region", handleProbeRegion)
	mux.HandleFunc("POST /api/k12/join", handleJoin)
	mux.HandleFunc("/", handleStatic)
	return mux
}

func handleProbeRegion(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, chatgpt.ProbeRegion(r.Context()))
}

func handleJoin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SessionJSON string `json:"session_json"`
		WorkspaceID string `json:"workspace_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "invalid_json"})
		return
	}
	info, err := chatgpt.ParseSessionJSON([]byte(body.SessionJSON))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, chatgpt.JoinWorkspace(r.Context(), body.WorkspaceID, info))
}

func handleStatic(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/")
	if path == "" {
		path = "index.html"
	}
	sub, err := fs.Sub(staticFS, "static")
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if _, err := fs.Stat(sub, path); err != nil {
		path = "index.html"
	}
	http.ServeFileFS(w, r, sub, path)
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}
