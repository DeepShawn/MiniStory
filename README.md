# 敲门声 · 小小说合集

[在线阅读](https://deepshawn.github.io/MiniStory/) · [从封面开始](https://deepshawn.github.io/MiniStory/#p=1) · [阅读二维码](knock-qr.png) · [原版 PDF](Knock.pdf)

本书由武汉大学附属中学 2028 届 1 班、2 班共同创作。网站以仓库中的 `Knock.pdf` 为唯一书稿来源，保留全部 116 页。

- 初次打开从封面开始，再次进入会继续上次的阅读进度，点击左上角书名可返回封面。可通过目录搜索篇名或作者，也可点击原书目录中的门。
- 仿真翻页保留原版插画和版式。可拖动上、下页角，向回拖动可取消翻页。也可使用方向键、左右滑动或点击书页翻页。右上角的扬声器可开启翻书声，默认静音。放大后可以拖动查看细节，点击缩放百分比复原。
- 电子阅读会按屏幕大小重排正文。在「阅读设置」调整字号、字体、行距及主题。封面、环衬等图像页保留单页显示。
- 点击页码可以跳到原书的指定页。二维码可分享当前进度或封面。阅读进度、书签和偏好只保存在当前浏览器中。

## 开发与发布

这是一个纯静态网站。运行 `python -m http.server 8765` 并打开 <http://localhost:8765/> 即可测试。GitHub Pages 从 `gh-pages` 分支根目录发布。更新 `main` 并测试后，用 `git push origin main:gh-pages` 同步发布分支。

`book/` 已包含生成的书页、文本、目录和跳转坐标。若同版 PDF 修订，可按 `tools/extract.py` 开头的说明重新生成。若页数、字体或版式变化，还需调整脚本中的页码与分栏规则并复核正文。

仿真模式中，封面和封底绕书脊转动。内页卷曲由 `curl.js` 计算，浏览器支持 WebGL 2 时使用书页正反面纹理。无法启用 WebGL 2 时改为平面折页，系统开启减少动态效果时直接切换。翻书声由浏览器的 Web Audio API 合成。

桌面纹理采用 Jenelle van Heerden 的 [Oak Veneer 03](https://polyhaven.com/a/oak_veneer_03)（Poly Haven，CC0）。图标来自 [Lucide](vendor/lucide-license.txt)。二维码由 [qrcode-generator](vendor/qrcode.js) 在浏览器本地生成。
