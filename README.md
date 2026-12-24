# Selene 3D Engine · v0.2.2

一个建立在 Three.js 之上的轻量级场景运行框架。仓库：https://github.com/soso454u/Selene-3D-EngineThree.js 负责渲染；Selene 负责场景注册、生命周期、资源引用、镜头、交互与可验证的状态。

这是第二阶段开发原型，不是完整游戏引擎。引擎和示范场景分开；不依赖 React / Vue，不修改 SillyTavern 后端。

## 快速预览

需要 Node.js 20 或更新版本（开发验证环境 Node.js 24）。解压后进入目录：

```sh
npm test
npm run dev
```

打开 http://localhost:4175 。两个示范场景使用项目内附带的 Three.js r160 和本地水彩资产，无需安装依赖、无需 CDN。若端口冲突，macOS/Linux 可用 `PORT=4176 npm run dev`。

**运行需要浏览器支持 WebGL**；没有可用 WebGL 上下文时，页面显示错误，不会假装已渲染。核心自动化测试用实际 Three.js 场景对象和模拟渲染器，验证高度场边界、贴图混合着色器注入、实例资源回收与性能控制；不代表 GPU 真机测试或实际着色器编译。浏览器 demo 为基础视觉验证，非上个版本完整农场：不含金币、作物成熟、扩建存档等玩法。既有农场站点与酒馆项目均未修改。

## 结构

```text
src/
  index.js          # Engine：场景切换、调度、输入、状态、生命周期
  index.d.ts        # TypeScript API 类型声明
  assets.js         # 引用计数与场景资源作用域
  format.js         # SSF v1 数据验证、受限状态 patch
  scene.schema.json # SSF JSON Schema（供编辑器/外部校验）
  camera.js         # 正交轨道镜头
  interaction.js    # Pointer Events、捏合、滚轮
  environment.js    # 可选默认光照环境
  terrain.js        # 确定性高度场、无缝地块、不规则地表
  watercolor.js     # 手绘贴图、顶点色、草地/泥土材质混合
  vegetation.js     # 草丛花卉的实例化交叉平面
  performance.js    # 画质预算、动态分辨率、动画帧率控制
examples/
  index.html        # 演示 UI
  packs.js          # 独立的农场/住宅资产及工厂，与核心分离
  art.js, art/      # 按画质选图、原画及 ready/ 预处理贴图
  vendor/           # 仅用于离线示例的 Three.js 与许可证
  server.js         # 开发预览服务
tools/
  build-art.js      # 离线拆图、透明边缘处理及 WebP 分档
tests/
  art.test.js       # 贴图选择、共享、失败重试和延迟释放
  webgl.html        # 独立浏览器回归页
  engine.test.js    # SSF / 缓存 / 并发切换 / 生命周期
  terrain.test.js   # 地块接缝、材质注入、实例化、移动端预算
```

原型用浏览器原生 ES Modules + TypeScript 类型声明实现，可零构建运行。核心不依赖示例的全局 THREE，应用可以由 Vite / npm 内部包管理 Three.js 实例，并按需动态导入。暂未迁移至编译型 TypeScript 源文件；类型声明随 API 更新，未进行 tsc 编译验证。

## 接入外部项目

将本目录作为本地包使用（或先提交独立私有 Git 仓库）；应用选择与测试版本兼容的 Three.js（优先 r160）。不要把示范所带全局 UMD 版再加载到已使用模块化 Three.js 的宿主。

```js
// 只在用户打开某个 3D 页面时调用。宿主拥有容器与业务状态。
const [{ SeleneEngine }, THREE] = await Promise.all([
  import('@selene/engine'),
  import('three')
]);
const engine = new SeleneEngine({
  container: document.querySelector('#world'), THREE, quality: 'auto'
});

engine.registerType('cube', ({ THREE, scope }) => {
  const geometry = scope.own(new THREE.BoxGeometry(1, 1, 1));
  const material = scope.own(new THREE.MeshStandardMaterial({ color: 0xa6bd93 }));
  return new THREE.Mesh(geometry, material);
});

engine.registerScene('room', {
  version: 1,
  scene: 'room',
  style: 'natural',
  camera: 'isometric',
  environment: { time: '16:30', weather: 'sunny', season: 'spring' },
  objects: [{ id: 'cube_01', type: 'cube', position: [0, 0.5, 0] }]
});

await engine.loadScene('room');
const unsubscribe = engine.on('select', ({ id }) => console.log(id));
engine.setTime('18:30');
engine.setWeather('cloudy');
// 暂离页面（保留已加载场景）
engine.pause();
engine.resume();
// 切换场景可复用渲染器；离开宿主页面彻底释放
const save = engine.serialize();
unsubscribe();
engine.dispose();
```

若宿主是 Shadow DOM，传入具体 HTMLElement 容器即可；引擎不依赖全局选择器，也不提供全局 UI 样式。应确保容器有实际宽高。关闭视图调用 `dispose()`；短暂隐藏可调用 `pause()`。

### 场景数据格式

- 只允许 SSF v1，最大 500 个对象，ID 必须唯一、受限长度；位置、旋转、缩放均要求有限数值；旋转单位为弧度。
- `style` / `type` 必须由宿主可信代码提前注册。JSON 不允许脚本、远程资源 URL、着色器或任意字段。JSON Schema 为格式参考；运行时进一步检查对象 ID 唯一及注册表。
- `scene`、`style`、`camera`、`objects` 为必填。环境默认 15:30 / sunny / spring。
- `camera` 支持 isometric / orbit 两种初始轨道视角，但都采用正交投影；以后另增第一人称、透视相机。
- `weather` 支持 sunny、cloudy，影响光照；不含降雨、降雪粒子。`season` 是可供场景包使用的状态字段，默认环境不会自动换季。
- 对象的几何、贴图、可选动画及交互语义均由可信工厂提供。

### AI / 角色卡联动

宿主负责解析模型响应、校验剧情证据、识别当前聊天角色。不要执行模型 HTML / JavaScript，也不要让模型直接操作资产加载器。对已授权、已加载的场景使用最小 patch，例如：

```json
{
  "environment": { "time": "18:30", "weather": "cloudy" },
  "objects": [{ "id": "cube_01", "position": [1, 0.5, 0] }]
}
```

`engine.applyPatch(patch)` 先校验全部候选状态，拒绝未知字段、对象新增、类型修改、重复 ID、无效数值。仅支持环境变化与现有对象变换；宿主仍需进行事件授权、消息隔离及证据判断。它不是记忆或模型身份校验器。空 patch 合法但无实际变化；场景级导入由宿主显式调用 `loadScene()`。状态序列化结果可以由宿主以角色/会话为键存入其现有存档系统，核心不会读取或覆盖现有 localStorage。

### 资源所有权

- 场景独占的 geometry/material/texture/renderer auxiliary 等用 `scope.own(resource)` 登记；资源必须实现 dispose()。销毁作用域自动回收。
- `await scope.asset(key, loader, disposer)` 共享资产。key 必须稳定、区分资产版本和用途；只在最后一个引用释放时销毁。加载失败允许重试。
- 避免在 scope.own 与 scope.asset 中重复登记同一个资源；禁止在两个作用域登记同一个独占资源。
- 工厂遵守 `signal` 取消、及时返回，并使用 scope 追踪异步申请的资源。不要直接使用全局 DOM 和长期计时器。自定义工厂主动创建的未登记资源不由引擎猜测所有权。
- 允许一个引擎实例切换场景；新场景成功构建后才替换旧场景。失败保持旧场景，连续切换时旧请求作废。资源加载器不保证强制取消底层网络请求；晚返回的资源会释放。
- 只有动画回调登记并启用时才持续渲染；静态场景使用按需重绘。页面隐藏、零尺寸容器、pause()、上下文丢失暂停渲染。
- auto 画质按粗指针设备采用 DPR 上限 1.35/1.65、像素预算 150 万/260 万；low 为 DPR 1、90 万像素；high 为 DPR 2、360 万像素。连续活跃帧出现压力时降低实际 DPR，恢复依赖持续稳定帧。粗指针/low 的动画-only 帧限制在约 30 FPS；交互与状态改变优先重绘。实例化草地已实现；光影、动态 LOD、glTF 加载器仍是后续可选模块。
- WebGL 上下文丢失会停止渲染并发出事件；恢复后请求重绘。真实设备的恢复效果和 Safari GPU 内存表现需专项验证。

## v0.2：水彩资产与自然地形

- **连续高度场**：`createHeightField()` 提供确定性的世界坐标采样、缓坡和局部平整区；`createTerrainGeometry()` 按世界位置产生 UV、法线、颜色及路径混合蒙版；相邻地块使用同一采样器与格距，即可拼接。
- **材质**：`createWatercolorMaterial()` 在同一地表网格内混合原始水彩草地、泥土图层，而非叠加平面矩形。混合方式依赖 Three.js r160 的标准材质 shader chunks，升级 Three.js 前应复验实际浏览器编译。
- **有机地块**：`createOrganicPatch()` 构造起伏边缘及多环地表；池塘与农田可按照地形高度贴合。
- **植被**：大树继续使用原始水彩 2.5D 插画；小草、花卉以一类纹理一个 InstancedMesh 批量处理，为数百个植被减少独立 draw calls。交叉平面是有体积感的低成本近似，不是完整枝叶模型。
- **按需贴图**：场景包在请求前按对象类型和画质选择 WebP。农场使用 18 张，住宅只需要 1 张灌木图。草地、路径、泥土和池水使用原生镜像平铺，贴图边长分别按画质取 256、384、512px。水彩原图仅用于离线生成。
- **性能面板**：示例提供 auto/low/high 画质、DPR、draw calls、三角形数量；这里只显示渲染统计，不声称已测得真实手机 FPS。
- **接口**：SSF v1 保持不变；新增模块仅供可信场景包调用。引擎本身不加载任何农场资产，未引入新外部依赖。

```js
import {
  createHeightField, createTerrainChunk, createWatercolorMaterial
} from '@selene/engine';

engine.registerType('land', async ctx => {
  const heightAt = createHeightField({ seed: 42, amplitude: 1.5 });
  const material = createWatercolorMaterial(ctx, { color: 0xa6bd93, vertexColors: true });
  const group = new ctx.THREE.Group();
  // Extend by new chunks without changing an existing chunk's shape.
  for (let x = 0; x < 2; x++) {
    group.add(createTerrainChunk(ctx, {
      origin: [x * 16, 0], cells: [32, 32], step: 0.5,
      heightAt, tileSize: 6
    }, material));
  }
  return group;
});
```

自然扩展的通用构建 API 已存在；示例包含四个连续地块，但尚未加入可交互的金币开垦、持久化存档或无限流式地形系统。

## 性能优化参考

运行 `npm run dev` 后，可打开 [WebGL 回归页](http://127.0.0.1:4175/tests/webgl.html) 记录镜头运动、静置和反复切换场景的结果。测量方法、限制和本地记录见 [docs/PERFORMANCE.md](docs/PERFORMANCE.md)。

示例已附带 `examples/art/ready/`，运行和测试无需安装图片工具。只有更换原画或修改预设时才需重建。在仓库根目录使用 Node.js 20.9+，执行以下命令，并将生成的 WebP 与预设一起保存。

```sh
npm install --no-save --package-lock=false sharp@0.35.6
npm run build:art
```

## 路线

1. v0.1：核心、SSF、资源作用域、轨道交互、两个独立示例（本包）。
2. v0.2：连续地形、贴图混合、实例化植被、移动端预算（本版本）。下一步迁入完整农场玩法及开垦存档，验证 iPhone Safari 真机表现。
3. 独立住宅包：房间布局、门窗/家具交互、天气插件、可选动画。
4. Selene 小手机 / SillyTavern adapter：按需挂载、Shadow DOM 容器、关闭销毁、角色/会话隔离；不改酒馆后端，先做原生 Safari / Chrome 测试，TauriTavern 兼容不作为核心约束。

本项目尚未对接 SillyTavern 或发布 npm。项目源码公开可查，许可证尚未由维护者选定；不自动授予第三方再分发许可。Three.js vendored 仅用于示例，许可证在 examples/vendor/THREE-LICENSE.txt；水彩素材为本次原型使用的原创生成式美术资产。
