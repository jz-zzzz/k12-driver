# k12-driver

一个本地运行的 ChatGPT K12 操作小工具：粘贴 ChatGPT Session JSON 后，可对 Workspace UUID 池发送 K12 Join，也可把教育 K12 身份的 Session 转成 Sub2API / CPA JSON。

## 功能

- Workspace UUID 池管理：添加、删除、多选；不选时默认使用全池。
- FREE Session：向选中的 K12 空间发送 Join 请求。
- 教育 K12 Session：转换为 Sub2API / CPA 格式并复制/下载。
- 出口地区预检：发送 Join 前检测当前本机出口，避免地区限制导致误操作。
- 本地运行：后端仅发请求，不入库、不落盘保存 Session。

> 不同的 K12 空间对应不同的 K12 身份，额度彼此独立。

## 快速使用

1. 打开 ChatGPT Session 页面：<https://chatgpt.com/api/auth/session>
2. 复制个人账号的完整 Session JSON，粘贴到页面里。
3. 在 UUID 池添加 Workspace UUID，选择要发送的 UUID；不选择则使用全池。
4. 点击「发送 Join」。
5. 刷新 ChatGPT，切换至对应 K12 空间。
6. 再次打开或刷新 Session 页面，复制新的 Session JSON，粘贴回来。
7. 点击「转Sub2」或「转CPA」生成配置 JSON。

## 开发构建

### 前端

```bash
cd frontend
npm install
npm run build
```

前端构建产物会输出到：

```text
internal/web/static/
```

### 后端

```bash
go build -o k12-driver.exe ./cmd/server
```

### 启动

```bash
./k12-driver.exe
```

默认监听：

```text
http://localhost:47822
```

## 项目结构

```text
cmd/server/                Go 服务入口
internal/chatgpt/          ChatGPT Session 解析、Join 请求、出口检测
internal/web/              HTTP API + 静态资源 embed
frontend/                  React + Vite 前端
internal/web/static/       前端构建产物
```

## 注意

- Session JSON 含敏感 token，请只在本机可信环境使用。
- 本工具不会把 Session 写入数据库或磁盘，但浏览器输入框内容会保存在本机 localStorage，方便刷新后继续使用。
- Workspace UUID 池也保存在浏览器 localStorage。
