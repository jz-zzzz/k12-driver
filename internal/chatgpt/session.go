package chatgpt

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

type SessionInfo struct {
	Email            string         `json:"email"`
	AccessToken      string         `json:"access_token"`
	SessionToken     string         `json:"session_token,omitempty"`
	RefreshToken     string         `json:"refresh_token,omitempty"`
	IDToken          string         `json:"id_token,omitempty"`
	AccountID        string         `json:"account_id,omitempty"`
	ChatGPTAccountID string         `json:"chatgpt_account_id,omitempty"`
	UserID           string         `json:"user_id,omitempty"`
	PlanType         string         `json:"plan_type,omitempty"`
	Expires          string         `json:"expires,omitempty"`
	Raw              map[string]any `json:"-"`
}

func ParseSessionJSON(raw []byte) (SessionInfo, error) {
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return SessionInfo{}, err
	}

	accessToken := firstNonEmpty(
		str(doc, "accessToken"), str(doc, "access_token"),
		strPath(doc, "tokens", "accessToken"), strPath(doc, "tokens", "access_token"),
		strPath(doc, "token", "accessToken"), strPath(doc, "token", "access_token"),
		strPath(doc, "credentials", "accessToken"), strPath(doc, "credentials", "access_token"),
	)
	if accessToken == "" {
		return SessionInfo{}, errors.New("缺少 accessToken")
	}

	payload := DecodeJWTPayload(accessToken)
	auth := mapFrom(payload, "https://api.openai.com/auth")
	profile := mapFrom(payload, "https://api.openai.com/profile")

	email := firstNonEmpty(
		strPath(doc, "user", "email"), str(doc, "email"), strPath(doc, "credentials", "email"),
		str(profile, "email"), str(payload, "email"),
	)
	if email == "" {
		return SessionInfo{}, errors.New("缺少 user.email")
	}

	accountID := firstNonEmpty(
		strPath(doc, "account", "id"), str(doc, "account_id"), str(doc, "chatgpt_account_id"),
		strPath(doc, "tokens", "accountId"), strPath(doc, "tokens", "account_id"),
		strPath(doc, "credentials", "chatgpt_account_id"), str(auth, "chatgpt_account_id"), str(auth, "account_id"),
	)
	chatgptAccountID := firstNonEmpty(str(doc, "chatgpt_account_id"), strPath(doc, "credentials", "chatgpt_account_id"), str(auth, "chatgpt_account_id"), accountID)
	userID := firstNonEmpty(strPath(doc, "user", "id"), str(doc, "user_id"), str(auth, "chatgpt_user_id"), str(auth, "user_id"))
	planType := strings.ToLower(firstNonEmpty(
		strPath(doc, "account", "planType"), strPath(doc, "account", "plan_type"), str(doc, "planType"), str(doc, "plan_type"),
		strPath(doc, "credentials", "plan_type"), str(auth, "chatgpt_plan_type"),
	))
	expires := firstNonEmpty(str(doc, "expires"), str(doc, "expiresAt"), str(doc, "expires_at"), str(doc, "expired"))
	if expires == "" {
		if exp, ok := payload["exp"].(float64); ok && exp > 0 {
			expires = time.Unix(int64(exp), 0).UTC().Format(time.RFC3339)
		}
	}

	return SessionInfo{
		Email:            email,
		AccessToken:      accessToken,
		SessionToken:     firstNonEmpty(str(doc, "sessionToken"), str(doc, "session_token"), strPath(doc, "tokens", "sessionToken"), strPath(doc, "credentials", "session_token")),
		RefreshToken:     firstNonEmpty(str(doc, "refreshToken"), str(doc, "refresh_token"), strPath(doc, "tokens", "refreshToken"), strPath(doc, "credentials", "refresh_token")),
		IDToken:          firstNonEmpty(str(doc, "idToken"), str(doc, "id_token"), strPath(doc, "tokens", "idToken"), strPath(doc, "credentials", "id_token")),
		AccountID:        accountID,
		ChatGPTAccountID: chatgptAccountID,
		UserID:           userID,
		PlanType:         planType,
		Expires:          expires,
		Raw:              doc,
	}, nil
}

func DecodeJWTPayload(token string) map[string]any {
	parts := strings.Split(token, ".")
	if len(parts) < 2 {
		return map[string]any{}
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return map[string]any{}
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		return map[string]any{}
	}
	return m
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if s := strings.TrimSpace(v); s != "" {
			return s
		}
	}
	return ""
}

func str(m map[string]any, key string) string {
	if m == nil {
		return ""
	}
	v, _ := m[key].(string)
	return strings.TrimSpace(v)
}

func strPath(m map[string]any, keys ...string) string {
	cur := m
	for i, k := range keys {
		if i == len(keys)-1 {
			return str(cur, k)
		}
		next, _ := cur[k].(map[string]any)
		cur = next
		if cur == nil {
			return ""
		}
	}
	return ""
}

func mapFrom(m map[string]any, key string) map[string]any {
	if m == nil {
		return map[string]any{}
	}
	v, _ := m[key].(map[string]any)
	if v == nil {
		return map[string]any{}
	}
	return v
}
