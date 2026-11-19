---
domain: 交易
---

# Controller: OrderController

> 本文档是 Controller 的**执行简报**：业务规则、接口契约、注意事项。

## 概述

- **Controller 职责**：订单域接口。
- **基础路径**：`@RequestMapping("/api/order")`。
- **相关 Flow**：`.luodleo/flows/order-submit.md`，订单提交链路后端。

## 接口契约

| 接口名 | 方法 | 路径 | 权限/角色 | 主要职责 | 调用方（Page / 服务） |
|--------|------|------|----------|---------|---------------------|
| `createOrder` | POST | `/api/order` | `ROLE_USER` | 创建订单 | `pages/order.md` |

### 关键接口说明

无。

## 业务规则

订单号唯一。

## 外部依赖的业务语义

- **消息队列**：topic `order.created`，订单创建后发送。

## 注意事项与坑

- [位置：`OrderService.create`] 金额用 Long 分。