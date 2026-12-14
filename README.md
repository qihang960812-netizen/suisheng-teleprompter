# 随声提词

<p>
  <a href="https://qihang960812-netizen.github.io/suisheng-teleprompter/"><img alt="随声官网" width="148" height="44" src=".github/links/home.svg"></a>
  <a href="https://qihang960812-netizen.github.io/suisheng-teleprompter/#film"><img alt="宣传片 54 秒" width="148" height="44" src=".github/links/play.svg"></a>
  <a href="https://qihang960812-netizen.github.io/suisheng-teleprompter/reader/"><img alt="打开提词器" width="148" height="44" src=".github/links/reader.svg"></a>
  <a href="https://qihang960812-netizen.github.io/suisheng-teleprompter/media/suisheng-kit.zip"><img alt="下载体验包" width="148" height="44" src=".github/links/download.svg"></a>
</p>

你说到哪，稿子就跟到哪。停下来想一句，字幕会等你。想重读时，直接点那一行。

[![点击观看随声提词 54 秒宣传片](docs/media/trailer.webp)](https://qihang960812-netizen.github.io/suisheng-teleprompter/#film)

## 先试读一段

打开[在线提词器](https://qihang960812-netizen.github.io/suisheng-teleprompter/reader/?mode=speech)，点「开始跟读」，允许使用麦克风。跟着示例稿读两句，停一下，再继续。点「编辑稿子」可以粘贴自己的文字或导入 TXT。

| 你的录制场景 | 直接打开 |
| --- | --- |
| 说话有停顿、会跳句或重来 | [语音跟读](https://qihang960812-netizen.github.io/suisheng-teleprompter/reader/?mode=speech)根据识别结果定位读到的字 |
| 环境安静，只需要出声时往下滚 | [声控滚动](https://qihang960812-netizen.github.io/suisheng-teleprompter/reader/?mode=voice)根据音量启停 |
| 想先排练，或不方便开麦克风 | [定速滚动](https://qihang960812-netizen.github.io/suisheng-teleprompter/reader/?mode=auto)按设定速度自动推进 |

点「Aa」可调字号、行距、读稿线和左右镜像，也能打开前置摄像头预览。稿件和进度保存在当前浏览器中。换设备前请在「编辑稿子」里导出备份。语音跟读使用系统或浏览器的语音识别服务，部分设备需要联网。

## 下载与使用

- **[官网与使用帮助](https://qihang960812-netizen.github.io/suisheng-teleprompter/#help)**　手机和电脑都可以打开。iPhone 上可用 Safari 的「添加到主屏幕」。
- **[完整体验包 · ZIP](https://qihang960812-netizen.github.io/suisheng-teleprompter/media/suisheng-kit.zip)**　解压后双击 `index.html` 看介绍，或打开 `reader/index.html` 离线定速提词。包内有「随声提词.app」和对应 Swift 源码。
- **[产品宣传片 · MP4](https://qihang960812-netizen.github.io/suisheng-teleprompter/media/suisheng.mp4)**　54 秒，1080p。[分章节观看](https://qihang960812-netizen.github.io/suisheng-teleprompter/#film) · [中文字幕](docs/media/zh.vtt)

原生应用适用于 Apple 芯片的 Mac，需 macOS 13 或更高版本。应用在本地签名，未经 Apple 公证。若系统限制打开，可使用网页版或从源码构建。

## 开发与测试

[产品官网](docs/) · [网页提词器](docs/reader/) · [Mac 源码](macos/) · [测试](tests/)

在仓库根目录运行 `python3 -m http.server 8765 --bind 127.0.0.1 --directory docs`，访问 [本机首页](http://127.0.0.1:8765/)。前端无需安装依赖，使用 Node.js 20 或更高版本运行 `npm test`。

在安装了 Xcode 命令行工具的 Apple 芯片 Mac 上构建应用。

```sh
cd macos
zsh test.zsh
zsh build.zsh
```

项目源码沿用 [MIT 许可](LICENSE)。
