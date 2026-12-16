# 自定义开场模板目录（`src/templates/intro/`）

本开源仓库**不内置个人片头模板**，你可以按以下任一方式处理片头：

1. **直接使用现成片头视频（推荐，零代码）**  
   将你做好的片头视频（支持带透明通道的 `.webm` / ProRes `.mov` 或普通 `.mp4`）放入 `public/intro/`，运行 `npm run assets:scan`（或在 `npm run market` 中点击「重新扫描」设为默认片头），也可在当期 `过程/剧本.json` 中显式指定：
   ```json
   "intro": {
     "mode": "video",
     "src": "intro/my-intro.webm",
     "durationInFrames": 90,
     "overlapFrames": 6
   }
   ```

2. **用 Remotion 编写自己的片头组件**  
   在本目录（`src/templates/intro/`）下新建你的 React 组件与 `meta.ts`（格式参考 `src/templates/hooks/` 下的任意模板）。运行 `npm run market` 时会自动收录到「开场模板」分类预览，并在 `src/components/IntroSlot.tsx` 中挂载即可。

3. **无片头模式（Hook 直连正片）**  
   在当期 `过程/剧本.json` 中写入：
   ```json
   "intro": { "mode": "none" }
   ```
   管线会自动将片头时长归零，Hook 结束后无缝进入正片。
