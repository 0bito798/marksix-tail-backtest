# 新澳门六合彩预测系统 V4.2｜Liquid Glass 版

基于 Next.js 15、React 19、Tailwind CSS v4 与 [Liquid Glass UI](https://liquidglass.onemorethink.dev/) 重构。

## 核心功能
- 新澳门六合彩最近 100 期开奖展示与最多 160 期滚动回测上下文
- **9 生肖** 10 套优化公式（原逻辑逐位保留）
- **8 尾数** 10 套优化公式（原逻辑逐位保留）
- **4 头数** 10 套优化公式（原逻辑逐位保留）
- **5 半波** 10 套优化公式（新增：红/蓝/绿 × 单/双 = 6 半波，排除最低 1 个；按官网 `macaujc.com` 规则，`49` 号归入「绿单」共 9/49）
- 20 / 30 / 50 / 100 期严格因果滚动回测（外层切片共享 + `validation` 起点记忆化缓存，较原版提速 **100×+**，且输出结果与原版逐位一致）
- 3 维 / 4 维（可选启用半波）组合号码筛选与自动最优组合搜索（`Int8Array` 预计算向量）
- 开奖前自动冻结预测、开奖后固定中 / 未中，兼容保留既有 `v5` 生肖/头/尾冻结记录，半波使用独立冻结键
- 跨年期号修复：`/api/history` 按 UTC+8 日历识别年末跨年（平年 365 / 闰年 366 / 休市跨年）并支持 `fallbackByExpect` 跨年回退补历史；年度历史请求并发拉取

## 目录结构
- `app/api/history/route.js`：开奖数据抓取、繁体归一化、波色/半波派生与跨年期号修复
- `lib/marksix/`：独立计算的生肖、尾数、头数、半波、冻结存储、组合筛选与跨年工具模块
- `components/liquid-glass/`：通过 `npx shadcn@4.24.1 add` 安装的 Liquid Glass 官方组件（保持原文件未修改）
- `components/dashboard/`：仪表盘视图、表格、组合筛选与说明折叠组件
- `tests/marksix.test.mjs`：波色/半波完备性、因果性、跨年期号与等价性测试

## 本地开发与验证
```bash
npm install
npm run dev
npm test
npm run build
```

部署至 Vercel 时直接保持根目录（Root Directory 留空），部署后先访问 `/api/history` 确认返回 `"ok": true`。

## 冻结说明
- 既有 `v5` 生肖/头/尾冻结键：`macaujc-predict-macau-predict-freeze-v5-{expect}`
- 新增半波独立冻结键：`macaujc-predict-halfwave-v1-{expect}`
- 均存储在当前浏览器 `localStorage`；同一浏览器刷新不会改变，清除站点数据或更换设备会丢失本地冻结记录。

> 说明：9 生肖、8 尾数、4 头数、5 半波历史滚动回测与自动组合搜索仅用于比较历史表现，不保证未来开奖结果；在 20–100 期样本上对大量组合寻优可能受短期随机波动影响。
