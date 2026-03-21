# bukeChat — Live2D 实时对话与口型同步

基于 **Live2D Cubism 4**、**[live2d-motionsync](https://github.com/liyao1520/live2d-motionSync)**（口型随音频）、**PixiJS** 与 **Vite** 的前端演示：与卡通角色文字或语音对话，角色按 TTS 音频做嘴型同步。

---

## 功能一览

| 模块 | 说明 |
|------|------|
| **大模型对话** | OpenAI 兼容 `POST …/chat/completions`；系统提示词偏向短句、口语、适合朗读。 |
| **语音合成 TTS** | 解码为 `AudioBuffer` 后由 **MotionSync** 驱动口型；**小米 MiMo**（`mimo-v2-tts`）走 `chat/completions` + `assistant`；其余走 **`/audio/speech`**。 |
| **语音输入** | **按住麦克风、松开发送**。**浏览器内置**（Web Speech API）或 **阿里云百炼多模态转写**（录音上传至 `…/multimodal-generation/generation`）。 |
| **视频小窗** | 舞台右上角 **本地摄像头**（`getUserMedia`），开启后占位提示隐藏；可关闭并停止轨道。 |
| **Live2D 表现** | **不跟随鼠标**（`autoInteract: false`）；**视线正视镜头**（对模型面部锚点做 `focus`，非画布几何中心）；可环境变量微调。 |
| **设置持久化** | 侧栏配置写入 **`localStorage`**（`bukechat-settings-v1`），与 `.env` 默认值合并，**保存后优先 localStorage**。 |
| **开发代理** | `npm run dev` 时按 `.env` 生成 **`/__proxy/chat`**、**`/__proxy/tts`**、**`/__proxy/dashscope`**；本地 **HTTP** 上游 `secure: false`（如 Ollama）。 |
| **顶栏入口** | **「⚙ 模型与 API 设置」** 展开侧栏设置并滚动到表单位置。 |
| **卡通形象切换** | 侧栏顶部 **「卡通形象（Live2D）」** 下拉框：**Kei Vowels Pro**、**Kei Basic**、**自定义（.env 路径）**；点 **「应用角色」** 热切换（会清空对话并重建 Pixi 场景）。 |

---

## 界面与操作

- **顶栏**：标题与说明；**「⚙ 模型与 API 设置」** 打开侧栏折叠块。
- **侧栏设置**（`<details>`）：标题 **「模型与 API 设置 — 点击本行可收起」**；再次点击标题或底部 **「收起设置」** 关闭。
- **卡通形象**：在 Tab 条 **上方** 选择角色后点 **「应用角色」**（与「保存设置」独立；进行中对话时不可切换）。
- **设置 Tab**：**大模型 LLM** | **TTS** | **语音识别**；底部 **「保存设置」** 一次保存全部 Tab（**不会**丢已选角色，因表单会合并写入 localStorage）。
- **对话区**：气泡历史；输入框 + **发送**；**麦克风**按住说话、松开发送（内置识别或百炼取决于 Tab 配置）。
- **舞台**：Live2D 画布；右上角 **开启摄像头 / 关闭**。

---

## 侧栏设置项说明

### 卡通形象（Live2D）

- **预设**：与 `src/config/character-presets.ts` 一致。  
- **Kei Vowels Pro**：`npm run download-model` → `public/models/kei_vowels_pro/`。  
- **Kei Basic**（[Live2D CubismWebMotionSyncComponents](https://github.com/Live2D/CubismWebMotionSyncComponents) 示例）：`npm run download-model-basic` → `public/models/kei_basic/`。  
- **两套一次下载**：`npm run download-models`。  
- **自定义（.env）**：在 `.env` 填写 `VITE_MODEL_URL` 与 `VITE_MOTIONSYNC_URL` 后，侧栏选 **「自定义」** 并应用。若未填全，会回退加载第一套内置路径。  
- 默认进入页面时的角色：环境变量 **`VITE_CHARACTER_PRESET`**（`kei-vowels-pro` | `kei-basic` | `custom-env`），可被 localStorage 覆盖。

### Tab：大模型 LLM

- **预设**：火山方舟 Coding、OpenAI、Azure OpenAI（模板）、DeepSeek、智谱、Moonshot、通义（DashScope 兼容）、百度千帆（模板）、Ollama、LM Studio、自定义。
- **Base URL / API Key / 模型**：与所选预设联动；可选「其他」自定义模型名。

### Tab：TTS

- **预设**：小米 MiMo、OpenAI Speech、自定义（OpenAI 式 `/audio/speech`）。
- **Base URL / API Key / 模型 / 音色**：`mimo-v2-tts` 自动走小米协议，否则走 OpenAI Speech 路径。

### Tab：语音识别

- **输入方式**：**浏览器内置**（依赖浏览器厂商云端服务，部分网络下 Chrome 会出现 **network** 错误）或 **阿里云百炼多模态转写**（需麦克风录音权限）。
- **语言**：仅对 **浏览器内置** 生效（BCP-47，如 `zh-CN`）。
- **百炼**（选多模态时）：根地址、API Key（**可留空，复用对话 Key**）、音频理解模型（如 `qwen2-audio-instruct`）。

---

## 配置优先级、跨域与代理

1. **首次**：以 `.env` 中 `VITE_*` 为默认。  
2. **侧栏保存后**：**localStorage** 覆盖运行时配置（含 Base、Key、模型、语音相关）。密钥仅存本机；勿在公共电脑保存。  
3. **开发代理** 仅由 **`.env`** 生成：若只在 UI 改 Base 而未改 `.env`，可能 **跨域**；请同步 `VITE_CHAT_BASE_URL` / `VITE_TTS_BASE_URL` / `VITE_DASHSCOPE_BASE_URL` 等并 **重启 `npm run dev`**。  
4. **`VITE_DEV_PROXY=false`**：关闭代理（直连，易触发 CORS）。  
5. **`vite preview` / 静态托管**：无内置代理，需后端转发或目标 API 支持 CORS。

---

## 如何更换卡通角色（Live2D）

「卡通角色」= **Cubism 4** 的 **`.model3.json`** + **MotionSync3** 的 **`.motionsync3.json`**。

### A. 使用内置两套（推荐先试）

1. 下载资源：`npm run download-models`（或分别 `download-model` / `download-model-basic`）。  
2. 侧栏打开设置，在 **卡通形象** 中选 **Kei Vowels Pro** 或 **Kei Basic**，点 **「应用角色」**。  
3. 可选：在 `.env` 设置 **`VITE_CHARACTER_PRESET`** 作为**首次打开**默认角色（`kei-vowels-pro` / `kei-basic` / `custom-env`）。

### B. 使用自己的模型目录

1. **硬性要求**：Cubism 4 + 与模型匹配的 **`.motionsync3.json`**（需在 Cubism Editor 配置 Motion Sync，见文末手册）。  
2. 将整个目录拷到 **`public/models/你的目录/`**。  
3. 在 **`.env`** 填写：

```bash
VITE_MODEL_URL=/models/你的目录/xxx.model3.json
VITE_MOTIONSYNC_URL=/models/你的目录/xxx.motionsync3.json
VITE_CHARACTER_PRESET=custom-env
```

4. 侧栏选 **「自定义（.env 的 …）」**，点 **「应用角色」**；或重启 dev（首次加载也会用该 URL）。

### C. 微调「正视镜头」

- `VITE_LIVE2D_FOCUS_FACE_Y`（默认 `0.2`，约 **0.15～0.28**）  
- `VITE_LIVE2D_FOCUS_FACE_X`（默认 `0`，**±0.03** 量级微调左右）

### D. 场景小结

| 场景 | 建议 |
|------|------|
| 快速体验 | `npm run download-model`，侧栏选 Kei Vowels Pro。 |
| 换另一套官方示例形象 | `npm run download-model-basic`，侧栏选 Kei Basic。 |
| 完全自定义路径 | `public/models` + `VITE_MODEL_*` + 预设 `custom-env` 或侧栏自定义项。 |
| 仅有立绘、无 motionsync3 | 须在编辑器配置 Motion Sync 或换用已带 `.motionsync3.json` 的模型。 |
| 版权 | 仅使用许可允许分发的素材。 |

---

## 快速开始

```bash
npm install
cp .env.example .env
# 编辑 .env，填入各 VITE_*（也可用侧栏保存到本机）

npm run download-models  # 可选：同时下载 Kei Vowels Pro + Kei Basic
# 或仅 npm run download-model
npm run dev              # 浏览器打开终端提示的本地地址
```

---

## 命令脚本

| 命令 | 作用 |
|------|------|
| `npm run dev` | 本地开发（Vite + 代理）。 |
| `npm run build` | `tsc` + 生产构建。 |
| `npm run preview` | 预览构建结果（**无**开发代理）。 |
| `npm test` | Vitest 单测。 |
| `npm run download-model` | 下载 **Kei Vowels Pro** 到 `public/models/kei_vowels_pro/`。 |
| `npm run download-model-basic` | 下载 **Kei Basic** 到 `public/models/kei_basic/`。 |
| `npm run download-models` | 连续执行上述两条。 |
| `npm run test-apis` | 用根目录 `.env` 自检对话 + TTS HTTP（Node）；代理异常时可 `unset HTTP_PROXY HTTPS_PROXY ALL_PROXY`。 |

---

## 单元测试范围

`api-url`、`runtime-config`、`character-presets`（角色资源 URL）、`dashscope-multimodal`、`speech-recognition-errors` 等。

---

## 环境变量（`.env`）完整表

所有 `VITE_` 会暴露到前端，**仅适合本地或演示**；正式环境请由后端代理 API，**勿把生产密钥写进前端仓库**。密钥若曾泄露，请在控制台 **轮换**。

| 变量 | 说明 |
|------|------|
| `VITE_CHAT_BASE_URL` | 对话 API 根地址 |
| `VITE_CHAT_API_KEY` | 对话 Bearer Token |
| `VITE_CHAT_MODEL` | 对话模型名 |
| `VITE_TTS_BASE_URL` | TTS 根地址 |
| `VITE_TTS_API_KEY` | TTS Bearer Token |
| `VITE_TTS_MODEL` | `mimo-v2-tts` → 小米协议；否则 → `/audio/speech` |
| `VITE_TTS_VOICE` | OpenAI 式 TTS 音色 |
| `VITE_TTS_FORMAT` | 如 `mp3` |
| `VITE_CHARACTER_PRESET` | 默认角色：`kei-vowels-pro`、`kei-basic`、`custom-env` |
| `VITE_MODEL_URL` | `custom-env` 或回退时用：`.model3.json` 路径 |
| `VITE_MOTIONSYNC_URL` | `custom-env` 或回退时用：`.motionsync3.json` 路径 |
| `VITE_LIVE2D_FOCUS_FACE_Y` | 正视微调：脸相对锚点向上，占模型高度比例（默认 `0.2`） |
| `VITE_LIVE2D_FOCUS_FACE_X` | 正视微调：左右占模型宽度比例（默认 `0`） |
| `VITE_SPEECH_LANG` | 浏览器语音识别语言 |
| `VITE_SPEECH_INPUT_MODE` | `browser` 或 `dashscope` |
| `VITE_DASHSCOPE_BASE_URL` | 百炼根地址（默认北京域名） |
| `VITE_DASHSCOPE_API_KEY` | 百炼 Key；可留空以复用对话 Key |
| `VITE_DASHSCOPE_AUDIO_MODEL` | 多模态音频模型，如 `qwen2-audio-instruct` |
| `VITE_DEV_PROXY` | `false` 关闭开发代理 |

兼容回退：`VITE_OPENAI_BASE_URL` / `VITE_OPENAI_API_KEY` / `VITE_OPENAI_MODEL`（见 `src/lib/runtime-config.ts`）。

更细的占位说明见仓库根目录 **`.env.example`**。

---

## 常见问题（简要）

- **语音识别 `network`**：多为内置识别无法访问浏览器厂商云端（如部分网络下 Chrome）。侧栏改为 **百炼多模态转写**，或调整网络。  
- **`Failed to fetch` / 跨域**：开发态用 `npm run dev` 并保证 `.env` 与 UI 中 Base 一致；勿直接打开 `dist` 文件协议访问。  
- **摄像头已开仍见「摄像头未开启」**：已用 CSS 保证 `[hidden]` 与占位样式不冲突；若仍异常请硬刷新缓存。

---

## 默认模型下载说明

- **Kei Vowels Pro**：`npm run download-model`，来源 [live2d-motionSync 文档示例](https://github.com/liyao1520/live2d-motionSync)。  
- **Kei Basic**：`npm run download-model-basic`，来源 [CubismWebMotionSyncComponents](https://github.com/Live2D/CubismWebMotionSyncComponents)（`Samples/Resources/Kei_basic`）。  

也可手动拷贝上述仓库内对应目录到 `public/models/`。更多说明见 **`public/models/PLACE_MODEL_HERE.txt`**。

---

## 相关文档

- [Live2D Motion Sync 手册](https://docs.live2d.com/en/cubism-editor-manual/motion-sync/)
- [live2d-motionsync](https://github.com/liyao1520/live2d-motionSync)
- [pixi-live2d-display](https://github.com/guansss/pixi-live2d-display)

---

## 许可与素材

Live2D 模型版权归原权利方；使用请遵守相应许可。本项目代码以仓库内 `package.json` 及依赖包许可为准。
