# 微信 Web - 即时通讯应用

一个仿微信风格的 Web 即时通讯应用，基于 Node.js + Express + Socket.IO 构建。

## 功能特性

- **群聊** - 所有在线用户共享的群聊频道
- **私聊** - 点击联系人发起一对一私聊
- **实时通讯** - 基于 WebSocket 的实时消息推送
- **在线状态** - 实时显示在线用户列表
- **未读消息** - 未读消息红点提醒
- **表情发送** - 内置表情选择器
- **消息历史** - 支持查看历史消息记录
- **免登录** - 通过 URL 参数或输入用户名即可使用

## 快速开始

```bash
# 安装依赖
yarn install

# 启动服务
yarn start
```

服务启动后访问：

- 直接访问 `http://localhost:3000` 输入用户名进入
- 或通过 URL 参数 `http://localhost:3000?userid=张三` 直接进入

## 多人聊天测试

在浏览器中打开多个标签页，分别使用不同的 userid 即可模拟多人聊天：

```
http://localhost:3000?userid=Alice
http://localhost:3000?userid=Bob
http://localhost:3000?userid=Charlie
```

## 技术栈

- **后端**: Node.js + Express + Socket.IO
- **前端**: 原生 HTML/CSS/JavaScript + Socket.IO Client
- **数据存储**: 内存存储（Demo 用途）

## 项目结构

```
├── server.js            # 后端服务器
├── public/
│   ├── index.html       # 主页面
│   ├── css/
│   │   └── style.css    # 仿微信样式
│   └── js/
│       └── app.js       # 前端逻辑
├── package.json
└── README.md
```
