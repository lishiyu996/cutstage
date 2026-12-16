// 由 market/scan.mjs 自动生成，请勿手动编辑。
import type { RegistryItem } from "../types";
import { SkewWhipEnter as C0 } from "../../src/templates/hooks/skew-whip-enter/index";
import { SlideDropHeadline as C1 } from "../../src/templates/hooks/slide-drop-headline/index";
import { SlideTiltEnter as C2 } from "../../src/templates/hooks/slide-tilt-enter/index";
import { Swish3DEnter as C3 } from "../../src/templates/hooks/swish-3d-enter/index";
import { ZoomBehindHeadline as C4 } from "../../src/templates/hooks/zoom-behind-headline/index";
import { ScreenCardPreview as C5 } from "../../src/components/ScreenCard";
import { ScreenCardPreview as C6 } from "../../src/components/ScreenCard";
import { ScreenCardPreview as C7 } from "../../src/components/ScreenCard";
import { ScreenCardPreview as C8 } from "../../src/components/ScreenCard";
import { BadgePop as C9 } from "../../src/components/overlays/badge-pop/index";
import { BubbleBlueRight as C10 } from "../../src/components/overlays/bubble-blue-right/index";
import { BubbleGreenLeft as C11 } from "../../src/components/overlays/bubble-green-left/index";
import { ClaudeCodeWindow as C12 } from "../../src/components/overlays/claude-code-window/index";
import { HighlightSweep as C13 } from "../../src/components/overlays/highlight-sweep/index";
import { PopCards as C14 } from "../../src/components/overlays/pop-cards/index";
import { SkewRibbonTag as C15 } from "../../src/components/overlays/skew-ribbon-tag/index";
import { SpotlightFocus as C16 } from "../../src/components/overlays/spotlight-focus/index";
import { SubtitleBar as C17 } from "../../src/components/overlays/subtitle-bar/index";
import { SubtitleBarGreen as C18 } from "../../src/components/overlays/subtitle-bar-green/index";

export const registry: RegistryItem[] = [
  {
    meta: {
      "id": "skew-whip-enter",
      "name": "右侧横贯 3D 急刹入场",
      "category": "hook",
      "tags": [
        "右侧急刹",
        "横贯全屏",
        "3D倾角",
        "4:3"
      ],
      "summary": "参考单机游戏辅助工具：紫底留白 2 帧后，横贯屏宽的 4:3 窗口从右侧高速切入，落位后顶边向右略降，卡片延伸至画面下方。",
      "sourceDir": "src/templates/hooks/skew-whip-enter",
      "entryFile": "src/templates/hooks/skew-whip-enter/index.tsx",
      "exportName": "SkewWhipEnter",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 39,
      "defaultProps": {
        "ratio": "4:3",
        "mediaType": "placeholder",
        "cardTheme": "dark",
        "delayFrames": 2
      }
    },
    component: C0 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "slide-drop-headline",
      "name": "右侧切入拉满 + 下压出字",
      "category": "hook",
      "tags": [
        "右侧切入",
        "满屏正平",
        "下压出字",
        "16:9"
      ],
      "summary": "参考大A可视化地图：16:9 窗口从右下角向上切入，左右出画（落位正平 0°），随后整体微缩并下压上沿，在窗口顶部后方弹出横排粗体大字。",
      "sourceDir": "src/templates/hooks/slide-drop-headline",
      "entryFile": "src/templates/hooks/slide-drop-headline/index.tsx",
      "exportName": "SlideDropHeadline",
      "durationInFrames": 144,
      "durationSec": 4.8,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 94,
      "defaultProps": {
        "ratio": "16:9",
        "mediaType": "placeholder",
        "cardTheme": "dark",
        "headline": "看穿市场",
        "headlineColor": "#FFFFFF",
        "dropFrom": 117
      }
    },
    component: C1 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "slide-tilt-enter",
      "name": "右侧 3D 斜飞入场",
      "category": "hook",
      "tags": [
        "3D入场",
        "右侧滑入",
        "左近右远",
        "4:3"
      ],
      "summary": "参考格式转换/Opus 5.5：4:3 窗口带暖光边从右侧 3D 透视高速切入，落位左近右远，底边向右抬升，可选右侧竖排大字滑入。",
      "sourceDir": "src/templates/hooks/slide-tilt-enter",
      "entryFile": "src/templates/hooks/slide-tilt-enter/index.tsx",
      "exportName": "SlideTiltEnter",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 39,
      "defaultProps": {
        "reference": "format-converter",
        "ratio": "4:3",
        "mediaType": "placeholder",
        "cardTheme": "dark",
        "glowColor": "#FFB84D",
        "sideTextColor": "#FFB224",
        "sideTextFrom": 41
      }
    },
    component: C2 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "swish-3d-enter",
      "name": "左下 3D 旋转甩入",
      "category": "hook",
      "tags": [
        "3D甩入",
        "左近右远",
        "左下入场",
        "9:16"
      ],
      "summary": "参考第49期怀旧游戏 / 第51期全网音乐：9:16 竖长卡从左下方斜切甩入并拉直，落位左近右远立体悬浮态并带柔和斜投影。",
      "sourceDir": "src/templates/hooks/swish-3d-enter",
      "entryFile": "src/templates/hooks/swish-3d-enter/index.tsx",
      "exportName": "Swish3DEnter",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 39,
      "defaultProps": {
        "reference": "games",
        "ratio": "9:16",
        "mediaType": "placeholder",
        "cardTheme": "dark",
        "tiltSide": "left-near"
      }
    },
    component: C3 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "zoom-behind-headline",
      "name": "景深推近 + 窗后藏字",
      "category": "hook",
      "tags": [
        "缩放推近",
        "窗后藏字",
        "左近右远",
        "4:3"
      ],
      "summary": "参考墨宝文稿校对：4:3 窗口从中央远景快速 3D 推近至左近右远、上沿向右抬升的超宽构图，随后粗体大字从窗口背后上沿升起。",
      "sourceDir": "src/templates/hooks/zoom-behind-headline",
      "entryFile": "src/templates/hooks/zoom-behind-headline/index.tsx",
      "exportName": "ZoomBehindHeadline",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 39,
      "defaultProps": {
        "ratio": "4:3",
        "mediaType": "placeholder",
        "cardTheme": "dark",
        "headline": "错别字多",
        "headlineColor": "#4DA3FF",
        "headlineFrom": 15,
        "glowColor": "#FFE2A8"
      }
    },
    component: C4 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "card-16-9",
      "name": "2D 样板卡 · 16:9 横屏",
      "category": "component",
      "tags": [
        "2D卡片",
        "16:9",
        "横屏",
        "录屏底座"
      ],
      "summary": "16:9 标准横屏 2D 平面卡片（960×540），带参考网格与四角方向标，用于模拟桌面全屏或宽屏软件录屏。",
      "sourceDir": "src/components",
      "entryFile": "src/components/ScreenCard.tsx",
      "exportName": "ScreenCardPreview",
      "durationInFrames": 30,
      "durationSec": 1,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 0,
      "compositionId": "card-16-9",
      "defaultProps": {
        "ratio": "16:9",
        "theme": "dark"
      }
    },
    component: C5 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "card-3-4",
      "name": "2D 样板卡 · 3:4 竖窗",
      "category": "component",
      "tags": [
        "2D卡片",
        "3:4",
        "竖窗",
        "录屏底座"
      ],
      "summary": "3:4 标准竖窗 2D 平面卡片（810×1080），带参考网格与四角方向标，用于模拟竖版网页窗口或工具主界面。",
      "sourceDir": "src/components",
      "entryFile": "src/components/ScreenCard.tsx",
      "exportName": "ScreenCardPreview",
      "durationInFrames": 30,
      "durationSec": 1,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 0,
      "compositionId": "card-3-4",
      "defaultProps": {
        "ratio": "3:4",
        "theme": "dark"
      }
    },
    component: C6 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "card-4-3",
      "name": "2D 样板卡 · 4:3 横窗",
      "category": "component",
      "tags": [
        "2D卡片",
        "4:3",
        "横窗",
        "录屏底座"
      ],
      "summary": "4:3 标准横窗 2D 平面卡片（960×720），带参考网格与四角方向标，用于模拟局部软件窗口或文稿编辑区。",
      "sourceDir": "src/components",
      "entryFile": "src/components/ScreenCard.tsx",
      "exportName": "ScreenCardPreview",
      "durationInFrames": 30,
      "durationSec": 1,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 0,
      "compositionId": "card-4-3",
      "defaultProps": {
        "ratio": "4:3",
        "theme": "dark"
      }
    },
    component: C7 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "card-9-16",
      "name": "2D 样板卡 · 9:16 竖屏",
      "category": "component",
      "tags": [
        "2D卡片",
        "9:16",
        "竖屏",
        "录屏底座"
      ],
      "summary": "9:16 标准竖屏 2D 平面卡片（720×1280），带参考网格与四角方向标，用于模拟手机竖屏或长页满屏录屏。",
      "sourceDir": "src/components",
      "entryFile": "src/components/ScreenCard.tsx",
      "exportName": "ScreenCardPreview",
      "durationInFrames": 30,
      "durationSec": 1,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": false,
      "previewFrame": 0,
      "compositionId": "card-9-16",
      "defaultProps": {
        "ratio": "9:16",
        "theme": "dark"
      }
    },
    component: C8 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-badge-pop",
      "name": "胶囊卖点弹窗",
      "category": "component",
      "tags": [
        "卖点",
        "胶囊",
        "标签",
        "弹入"
      ],
      "summary": "用短促弹入的胶囊标签逐个呈现工具卖点。",
      "sourceDir": "src/components/overlays/badge-pop",
      "entryFile": "src/components/overlays/badge-pop/index.tsx",
      "exportName": "BadgePop",
      "durationInFrames": 75,
      "durationSec": 2.5,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 48,
      "compositionId": "overlay-badge-pop",
      "defaultProps": {
        "anchorY": 840,
        "mode": "stack",
        "badges": [
          {
            "text": "没有广告",
            "from": 3,
            "tone": "blue"
          },
          {
            "text": "不用登录",
            "from": 26,
            "tone": "green"
          }
        ]
      },
      "propsDoc": {
        "badges": "标签列表。填写 text、from，可选 durationInFrames、tone 和 icon。时间单位为帧，省略时长则持续到组件结束或下一枚替换。tone 选 blue、green、purple、orange，默认 blue。icon 为文字或表情。",
        "anchorY": "首枚胶囊中心距画布顶部的像素值，默认 840。堆叠时后续胶囊向下排列。",
        "mode": "stack 按入场时间向下堆叠（默认）。replace 依次换成最新入场的标签。"
      }
    },
    component: C9 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-bubble-blue-right",
      "name": "对话气泡 · 蓝底右下尖角",
      "category": "component",
      "tags": [
        "弹窗",
        "对话气泡",
        "卖点",
        "蓝色",
        "透明叠层"
      ],
      "summary": "复刻 10月25日 参考片末尾蓝底白字气泡弹窗：右下尖角锚点过冲弹入，支持垂直动态模糊向上冲出。",
      "sourceDir": "src/components/overlays/bubble-blue-right",
      "entryFile": "src/components/overlays/bubble-blue-right/index.tsx",
      "exportName": "BubbleBlueRight",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 24,
      "compositionId": "overlay-bubble-blue-right",
      "defaultProps": {
        "text": "无需登录",
        "x": 250,
        "y": 534,
        "enterFrom": 0,
        "exitFrom": 45
      },
      "propsDoc": {
        "text": "气泡内展示文案（建议 2–5 字短词，自动限宽在安全区内）",
        "x": "气泡左上角横坐标（1080×1920 安全区内，默认 250）",
        "y": "气泡左上角纵坐标（1080×1920 安全区内，默认 534）",
        "width": "可选，自定义气泡宽度（px）",
        "height": "可选，自定义气泡主体高度（默认 201）",
        "fontSize": "可选，字号（默认 148）",
        "bgColor": "可选，气泡填充色（默认 #3A54FB）",
        "textColor": "可选，文字颜色（默认 #FFFFFF）",
        "enterFrom": "弹入起始帧（默认 0）",
        "exitFrom": "垂直动态模糊上冲离场起始帧；传 null 则常驻不退场（默认 45）",
        "scale": "可选，整体缩放倍率（默认 1）"
      }
    },
    component: C10 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-bubble-green-left",
      "name": "对话气泡 · 绿底左下尖角",
      "category": "component",
      "tags": [
        "弹窗",
        "对话气泡",
        "卖点",
        "荧光绿",
        "透明叠层"
      ],
      "summary": "复刻 10月25日 参考片末尾荧光绿底黑字气泡弹窗：左下尖角锚点过冲弹入，支持垂直动态模糊向上冲出。",
      "sourceDir": "src/components/overlays/bubble-green-left",
      "entryFile": "src/components/overlays/bubble-green-left/index.tsx",
      "exportName": "BubbleGreenLeft",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 24,
      "compositionId": "overlay-bubble-green-left",
      "defaultProps": {
        "text": "完全免费",
        "x": 180,
        "y": 980,
        "enterFrom": 0,
        "exitFrom": 45
      },
      "propsDoc": {
        "text": "气泡内展示文案（建议 2–5 字短词，自动限宽在安全区内）",
        "x": "气泡左上角横坐标（1080×1920 安全区内，默认 180）",
        "y": "气泡左上角纵坐标（1080×1920 安全区内，默认 980）",
        "width": "可选，自定义气泡宽度（px）",
        "height": "可选，自定义气泡主体高度（默认 215）",
        "fontSize": "可选，字号（默认 152）",
        "bgColor": "可选，气泡填充色（默认 #B8FF4B）",
        "textColor": "可选，文字颜色（默认 #262825）",
        "enterFrom": "弹入起始帧（默认 0）",
        "exitFrom": "垂直动态模糊上冲离场起始帧；传 null 则常驻不退场（默认 45）",
        "scale": "可选，整体缩放倍率（默认 1）"
      }
    },
    component: C11 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-claude-code-window",
      "name": "Claude Code 镜像窗",
      "category": "component",
      "tags": [
        "终端",
        "Claude Code",
        "打字机",
        "代码演示",
        "透明叠层"
      ],
      "summary": "真实 Claude Code 终端镜像窗（移植自 cyxj-shots）：Prompt 逐字打出，工具调用与回应逐行落下，支持内容自动上滚与状态进度条。",
      "sourceDir": "src/components/overlays/claude-code-window",
      "entryFile": "src/components/overlays/claude-code-window/index.tsx",
      "exportName": "ClaudeCodeWindow",
      "durationInFrames": 210,
      "durationSec": 7,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 150,
      "compositionId": "overlay-claude-code-window",
      "defaultProps": {
        "size": "standard",
        "theme": "light",
        "showHeader": true,
        "model": "Opus 5 with xhigh effort · Claude Max",
        "cwd": "~/项目/自动剪辑",
        "promptText": "把这条口播的 SRT 归成语义段，每段配一个画面意图，写进 storyboard-plan.json。",
        "typeCpf": 2,
        "lines": [
          {
            "kind": "tool",
            "text": "Read(public/captions.srt)"
          },
          {
            "kind": "result",
            "text": "Read 212 lines"
          },
          {
            "kind": "dot",
            "text": "归成 14 个语义段。每段一个画面意图，不切声音。"
          },
          {
            "kind": "tool",
            "text": "Write(storyboard-plan.json)"
          },
          {
            "kind": "result",
            "text": "Wrote 14 segments"
          },
          {
            "kind": "dot",
            "text": "计划写好了，开审片台可以逐段看。"
          }
        ],
        "lineGap": 12,
        "statusCwd": "自动剪辑",
        "branch": "(main)",
        "statusModel": "Opus 5",
        "percentFrom": 8,
        "percentTo": 14,
        "modeText": "⏵⏵ auto mode on",
        "modeExtra": "",
        "agents": [],
        "fontSize": 18
      },
      "propsDoc": {
        "size": "窗体预设尺寸：standard（居中 768×760，默认）/ tall（加高 768×1080）/ full（满安全区 768×1360）",
        "theme": "配色主题：light（奶油浅色，默认）/ dark（深色终端）",
        "windowTitle": "顶栏居中标题（留空则只显示红黄绿灯）",
        "showHeader": "是否显示顶部 ASCII 品牌块（默认 true）",
        "model": "品牌块第 2 行模型信息",
        "cwd": "品牌块第 3 行工作目录",
        "promptText": "❯ 后逐字打出的用户输入文本",
        "typeCpf": "打字速度：每几帧打 1 个字（默认 2，越小越快）",
        "lines": "Claude 回应行数组，每项含 kind（tool / result / dot / plain / dim）与 text",
        "lineGap": "相邻回应行之间的间隔帧数（默认 12）",
        "statusCwd": "状态行左侧短路径",
        "branch": "状态行分支名（默认 (main)）",
        "statusModel": "状态行模型短名（默认 Opus 5）",
        "percentFrom": "状态行进度条起始百分比",
        "percentTo": "状态行进度条结束百分比",
        "modeText": "底部模式行文字（留空字符串则隐藏模式行）",
        "modeExtra": "模式行右侧附加提示（如 ← 2 agents）",
        "agents": "底部 Agent 面板列表（含 name、excerpt、meta，留空则隐藏面板）",
        "fontSize": "终端正文字号（默认 18）"
      }
    },
    component: C12 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-highlight-sweep",
      "name": "荧光笔划词条",
      "category": "component",
      "tags": [
        "荧光笔",
        "划词",
        "文字",
        "强调"
      ],
      "summary": "从左到右刷亮录屏中的重点文本区域，落位后持续显示。",
      "sourceDir": "src/components/overlays/highlight-sweep",
      "entryFile": "src/components/overlays/highlight-sweep/index.tsx",
      "exportName": "HighlightSweep",
      "durationInFrames": 75,
      "durationSec": 2.5,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 50,
      "compositionId": "overlay-highlight-sweep",
      "defaultProps": {
        "highlights": [
          {
            "x": 0.23,
            "y": 0.42,
            "width": 0.54,
            "height": 0.023,
            "from": 6,
            "color": "#FFE047"
          },
          {
            "x": 0.23,
            "y": 0.465,
            "width": 0.41,
            "height": 0.023,
            "from": 31,
            "color": "#B983FF"
          }
        ]
      },
      "propsDoc": {
        "highlights": "高亮区域列表。左上角 x、y 与 width、height 均为画布 0..1 比例。from 是起始帧，sweepFrames 默认 12，opacity 默认 0.55。color 可选黄 #FFE047（默认）、紫 #B983FF、青 #4DF0C8，或自定义 CSS 颜色。"
      }
    },
    component: C13 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-pop-cards",
      "name": "弹出卡片",
      "category": "component",
      "tags": [
        "卡片",
        "弹出",
        "透明叠层"
      ],
      "summary": "依次弹出带文字和可选设备图标的卡片，统一缩小淡出。",
      "sourceDir": "src/components/overlays/pop-cards",
      "entryFile": "src/components/overlays/pop-cards/index.tsx",
      "exportName": "PopCards",
      "durationInFrames": 64,
      "durationSec": 2.13,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 38,
      "compositionId": "overlay-pop-cards",
      "defaultProps": {
        "cards": [
          {
            "label": "手机",
            "sub": "随时打开就玩",
            "icon": "phone"
          },
          {
            "label": "电脑",
            "sub": "大屏键鼠畅玩",
            "icon": "desktop"
          }
        ],
        "exitFrom": 57
      },
      "propsDoc": {
        "cards": "按弹出顺序填写卡片，包含必填标题 label、可选副标题 sub 和设备图标 icon",
        "exitFrom": "统一收起的起始帧",
        "stagger": "相邻卡片弹出的间隔帧数（默认 25）"
      }
    },
    component: C14 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-skew-ribbon-tag",
      "name": "斜切缎带字体条 · 双格式双配色",
      "category": "component",
      "tags": [
        "字体条",
        "弹窗",
        "斜切",
        "缎带",
        "荧光绿",
        "明黄",
        "透明叠层"
      ],
      "summary": "拆自「黑色星期五 / 超市也疯狂」双层参考图的可复用字体条：提供左下折角（top-left-fold）与右下垂尾（bottom-right-tail）两种格式，每种格式均配完整粗黑闭合边框并支持荧光绿 / 明黄双色。",
      "sourceDir": "src/components/overlays/skew-ribbon-tag",
      "entryFile": "src/components/overlays/skew-ribbon-tag/index.tsx",
      "exportName": "SkewRibbonTag",
      "durationInFrames": 60,
      "durationSec": 2,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 20,
      "compositionId": "overlay-skew-ribbon-tag",
      "defaultProps": {
        "text": "一比一复刻",
        "variant": "top-left-fold",
        "color": "green",
        "x": 540,
        "y": 840,
        "fontSize": 84,
        "scale": 1,
        "enterFrom": 0,
        "exitFrom": 48
      },
      "propsDoc": {
        "text": "字体条文案（建议 2–6 字，自动按字数适配宽度）",
        "variant": "几何格式：top-left-fold（左下黑折角）或 bottom-right-tail（右下黑垂尾）",
        "color": "配色：green（#08E628 荧光绿）或 yellow（#FFEC00 明黄）",
        "x": "中心横坐标（1080×1920 画布，默认 540）",
        "y": "中心纵坐标（1080×1920 画布，默认 840）",
        "fontSize": "字号 px（默认 84）",
        "scale": "整体缩放倍率（默认 1）",
        "enterFrom": "弹入起始帧（默认 0）",
        "exitFrom": "离场起始帧；传 null 常驻（默认 48）"
      }
    },
    component: C15 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-spotlight-focus",
      "name": "局部聚光灯框",
      "category": "component",
      "tags": [
        "聚光灯",
        "暗罩",
        "录屏",
        "焦点"
      ],
      "summary": "用带描边的透明窗口露出录屏功能区，同时压暗周围画面。",
      "sourceDir": "src/components/overlays/spotlight-focus",
      "entryFile": "src/components/overlays/spotlight-focus/index.tsx",
      "exportName": "SpotlightFocus",
      "durationInFrames": 90,
      "durationSec": 3,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 44,
      "compositionId": "overlay-spotlight-focus",
      "defaultProps": {
        "dimOpacity": 0.52,
        "items": [
          {
            "x": 0.19,
            "y": 0.41,
            "width": 0.62,
            "height": 0.075,
            "from": 0,
            "durationInFrames": 30,
            "label": "搜索框"
          },
          {
            "x": 0.43,
            "y": 0.43,
            "width": 0.4,
            "height": 0.085,
            "from": 30,
            "durationInFrames": 30,
            "label": "智能排版"
          },
          {
            "x": 0.16,
            "y": 0.39,
            "width": 0.42,
            "height": 0.09,
            "from": 60,
            "durationInFrames": 30,
            "label": "导出选项"
          }
        ]
      },
      "propsDoc": {
        "items": "窗口列表。左上角 x、y 与 width、height 均为画布 0..1 比例，from、durationInFrames 单位为帧。borderRadius 单位为像素，默认 24。label 可选。重叠时先列出的有效窗口优先。",
        "dimOpacity": "暗罩不透明度，范围 0..1，默认 0.52。"
      }
    },
    component: C16 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-subtitle-bar",
      "name": "底部字幕条",
      "category": "component",
      "tags": [
        "字幕",
        "口播",
        "普惠体",
        "安全区"
      ],
      "summary": "固定落在底部安全区的纯黑圆角底 + 荧光绿粗黑体字幕，支持多句时间轴与快速淡入。",
      "sourceDir": "src/components/overlays/subtitle-bar",
      "entryFile": "src/components/overlays/subtitle-bar/index.tsx",
      "exportName": "SubtitleBar",
      "durationInFrames": 90,
      "durationSec": 3,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 25,
      "compositionId": "overlay-subtitle-bar",
      "defaultProps": {
        "y": 1460,
        "color": "#75FFB5",
        "lines": [
          {
            "text": "不用登录，没有广告",
            "from": 0,
            "durationInFrames": 42
          },
          {
            "text": "直接点一下就能开始玩",
            "from": 45,
            "durationInFrames": 45
          }
        ]
      },
      "propsDoc": {
        "text": "单句字幕，在 lines 缺省或为空时显示。",
        "lines": "逐句时间轴，每项填写 text、from、durationInFrames，可选 highlight。",
        "color": "字幕主字色（默认荧光绿 #75FFB5，默认使用阿里巴巴普惠体 3.0 115 Black）。",
        "highlight": "单句模式可选高亮关键词。",
        "highlightColor": "可选关键词强调色；不填时整句统一为主字色。",
        "y": "字幕中心纵坐标，默认 1460（底部安全区 1380-1520）。",
        "bottomOffset": "可选，距底边像素值；设置后覆盖 y。"
      }
    },
    component: C17 as unknown as RegistryItem["component"],
  },
  {
    meta: {
      "id": "overlay-subtitle-bar-green",
      "name": "底部字幕条 · 荧光绿硬切",
      "category": "component",
      "tags": [
        "字幕",
        "口播",
        "普惠体",
        "绿字",
        "安全区"
      ],
      "summary": "成片默认底部字幕：纯黑圆角底框搭配阿里巴巴普惠体 Black #69F0AE 绿字，逐句硬切显示。",
      "sourceDir": "src/components/overlays/subtitle-bar-green",
      "entryFile": "src/components/overlays/subtitle-bar-green/index.tsx",
      "exportName": "SubtitleBarGreen",
      "durationInFrames": 90,
      "durationSec": 3,
      "fps": 30,
      "width": 1080,
      "height": 1920,
      "transparent": true,
      "previewFrame": 20,
      "compositionId": "overlay-subtitle-bar-green",
      "defaultProps": {
        "color": "#69F0AE",
        "fontSize": 57,
        "bottomOffset": 515,
        "lines": [
          {
            "text": "它能让你无痛",
            "from": 0,
            "durationInFrames": 30
          },
          {
            "text": "加入风灵月影宗",
            "from": 30,
            "durationInFrames": 30
          },
          {
            "text": "打boss终于可以重拳出击了",
            "from": 60,
            "durationInFrames": 30
          }
        ]
      },
      "propsDoc": {
        "text": "单句字幕，在 lines 缺省或为空时显示。",
        "lines": "逐句时间轴，每项填写 text、from、durationInFrames，可选 highlight。时间单位为帧，重叠时先列出的正在播出的句子优先。",
        "color": "字幕文字填充色，默认 #69F0AE。",
        "highlight": "可选默认高亮关键词，逐句 highlight 优先。不传则整句统一使用 color。",
        "highlightColor": "关键词高亮颜色，默认 #FFFFFF。",
        "fontSize": "字号（1080×1920 基准），默认 57。",
        "y": "字幕中心距画布顶部的像素值，优先于 bottomOffset。",
        "bottomOffset": "字幕中心距画布底部的像素值，默认 515（对应 y = 1405）。"
      }
    },
    component: C18 as unknown as RegistryItem["component"],
  },
];
