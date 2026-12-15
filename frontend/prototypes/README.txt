前端界面原型

调度台入口：dispatch-overview/app/index.html
船员端入口：crew-receipt/crew/index.html

这两个目录分别来自“调度台-运行总览.zip”和“船员端-收货终端.zip”。
每个目录都包含独立的静态页面、样式和脚本，可以直接用浏览器打开对应的 index.html。
压缩包没有附带其样式引用的字体文件，因此这里删除了失效的字体加载声明，页面会使用系统字体。

这些页面使用 AeroDrop 名称和本地模拟数据，仅用于查看界面与交互设计。
这些页面没有接入 WaveNest 的后端接口，也没有替换 frontend/src 中的正式前端代码。
