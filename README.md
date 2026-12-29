# <img src="mark.svg" width="36" alt=""> SkyShift / Orbit

**A live orbital window for your browser.** Fly over Earth, follow the twilight line or zoom out to the solar system.

[**Launch Orbit · 在线体验**](https://j20213003123-gif.github.io/SkyShift/) · [Offline ZIP · 离线下载](https://github.com/j20213003123-gif/SkyShift/archive/refs/heads/main.zip) · [Accelerated tour · 动态预览](orbit.gif) · [Feedback · 反馈](https://github.com/j20213003123-gif/SkyShift/issues/new/choose)

[![Launch SkyShift. Earth from the orbital observatory](preview.jpg)](https://j20213003123-gif.github.io/SkyShift/)

**Try this first** — open the demo, choose Twilight, then click the sky to hide the clock. Use ← and → to change views. Esc brings back the controls.

If you would come back to this view, **star SkyShift** to find it again. [Tell us which scene you kept](https://github.com/j20213003123-gif/SkyShift/issues/new/choose) and what you would change.

## Under the hood

WebGL 2 renders the planet, drifting clouds and orbital hardware. A simpler canvas scene takes over when WebGL is unavailable. The browser loads textures on demand and stops the frame loop on hidden tabs. The orbits are artistic simulations.

## Run offline
 Open **index.html** after extraction. No server, account, app launch or analytics. The optional attribution links lead to external sites.

## 昼夜航线 · 轨道版

解压后打开 index.html。点击天空收起界面，左右方向键切景，Esc 恢复。支持中英文。WebGL 2 不可用时自动切换至简化画面。轨道与时间为艺术模拟。此版本不接管 Windows 桌面。

喜欢这个视角，可以点右上角 Star 收藏。另一个作品 [异海 XenoTide](https://github.com/j20213003123-gif/XenoTide) 让你画一条线，演化出一只发光水母。

## Credits

Original JavaScript and HTML are distributed under the [MIT license](LICENSE). Textures © Solar System Scope (INOVE), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [individual sources, hashes and changes](assets/orbit-CREDITS.md). The web player loads maps by scene. For offline use, textures.js stores the original maps as Base64. The time-compressed animated tour, preview, posters and baked renders reproject and light the maps, with compositing and an original spacecraft. We offer the bundled render images, animated tour and preview under CC BY 4.0 with credit to SkyShift and Solar System Scope. Keep these notices in redistributions.
