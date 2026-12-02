# vLLM Ascend PD 分离教程

[在线阅读](https://nwpu-zxr.github.io/vllm-ascend-pd-tutorial/) · [下载离线单文件](standalone.html)

23 页中文交互教程，覆盖基础概念、请求生命周期、Scheduler、KV 注册与传输、GLM-5.3-Flash Hybrid 分组与物理内存、TP 不对等、DCP、Layerwise 和常见问题。

使用目录或方向键切页，点击源码按钮查看固定版本代码，按 Esc 关闭。无需安装依赖；直接打开 `standalone.html` 即可离线阅读。

## GLM 物理内存图

同一层的缓存可以占用多个物理 block。图中每格同时标明层名和物理块号；例如 `main[0]` 的 L3 MLA / b=1 与 L3 MLA / b=2 属于同一层的不同缓存页。示例地址与块号用于教学，并非设备内存快照。

## 源码版本与验证范围

- vLLM：`8cbf54392096bb54c605d75e7ec1f6c3fc21d318`
- vLLM Ascend：`14fee16806a87674424f821a252a14d80aceab52`
- GLM 模型配置：`zai-org/GLM-5.3-Flash@46a050bec13002ad29ee795c16e61cf4fa3c4a9c`

源码链接与片段校验值见 `source-manifest.json`。两份代码是阅读快照，不是已验证的联装组合；具体后端、模型与并行组合的支持范围需按实际版本核实。

本次检查覆盖 23 页、1440/1024/390 像素视口、69 个源码入口及交互算例。页面无 JavaScript 错误，离线版无子资源请求。布局与块映射通过静态分析和隔离 CPU 算例核对；未执行 NPU、真实 KV 传输、模型精度或性能测试。

## 本地维护

修改 HTML、CSS 或 JS 后执行：

```sh
python scripts/build_standalone.py
```

刷新固定版本的公开源码片段：

```sh
python scripts/update_sources.py
python scripts/build_standalone.py
```

GitHub Pages 从 main 分支根目录发布，入口为 `index.html`。

## 署名与许可

教学组织参考 [CP-Viz](https://github.com/pisceskkk/CP-Viz/tree/65221e9384cca8edbcfa6b8d4ee389f567c84b98)。vLLM / vLLM Ascend 代码节选版权属于各自贡献者，保留固定版本链接及源码声明。教程以 Apache-2.0 许可发布，见 [LICENSE-APACHE-2.0.txt](LICENSE-APACHE-2.0.txt)。内容由 nwpu-zxr 与 OpenAI Codex 协作整理。
