package chatgpt

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type JoinResult struct {
	OK          bool          `json:"ok"`
	Success     bool          `json:"success"`
	WorkspaceID string        `json:"workspace_id"`
	HTTPStatus  int           `json:"http_status,omitempty"`
	Email       string        `json:"email,omitempty"`
	PlanType    string        `json:"plan_type,omitempty"`
	Error       string        `json:"error,omitempty"`
	BodyPreview string        `json:"body_preview,omitempty"`
	Region      *RegionResult `json:"region,omitempty"`
}

func JoinWorkspace(ctx context.Context, workspaceID string, info SessionInfo) JoinResult {
	workspaceID = strings.TrimSpace(workspaceID)
	res := JoinResult{OK: true, WorkspaceID: workspaceID, Email: info.Email, PlanType: info.PlanType}
	if workspaceID == "" {
		res.OK = false
		res.Error = "workspace_id_required"
		return res
	}

	region := ProbeRegion(ctx)
	res.Region = &region
	if !region.OK || region.Blocked {
		res.OK = false
		res.Error = "probe_region_blocked"
		return res
	}

	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	url := fmt.Sprintf("https://chatgpt.com/backend-api/accounts/%s/invites/request", workspaceID)
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, url, strings.NewReader("{}"))
	applyJoinHeaders(req, workspaceID, info.AccessToken)
	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		res.OK = false
		res.Error = "network_error: " + err.Error()
		return res
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
	preview := bodyPreview(string(body), 500)
	res.HTTPStatus = resp.StatusCode
	res.BodyPreview = preview
	res.Success = resp.StatusCode >= 200 && resp.StatusCode < 300
	if !res.Success {
		res.Error = classifyJoinError(resp.StatusCode, preview)
	}
	return res
}

func applyJoinHeaders(req *http.Request, workspaceID, accessToken string) {
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "*/*")
	req.Header.Set("Origin", "https://chatgpt.com")
	req.Header.Set("Referer", fmt.Sprintf("https://chatgpt.com/g/%s/settings", workspaceID))
	req.Header.Set("User-Agent", BrowserUA)
	req.Header.Set("Sec-Fetch-Site", "same-origin")
	req.Header.Set("Sec-Fetch-Mode", "cors")
	req.Header.Set("Sec-Fetch-Dest", "empty")
	req.Header.Set("oai-device-id", RandomDeviceID())
	req.Header.Set("oai-language", "en-US")
}

func classifyJoinError(status int, body string) string {
	lower := strings.ToLower(body)
	switch {
	case isCFChallenge(body):
		return "cf_challenge"
	case status == 401 && strings.Contains(lower, "same domain"):
		return "domain_restricted"
	case status == 401:
		return "unauthorized"
	case status == 404:
		return "workspace_not_found"
	case status == 403:
		return "forbidden_or_region_blocked"
	case status >= 400:
		return fmt.Sprintf("http_%d", status)
	default:
		return ""
	}
}
