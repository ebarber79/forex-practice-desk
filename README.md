# Forex Practice Desk

A sandbox candlestick chart for practicing forex orders with **simulated prices and fake money**. Nothing here is a live market, a broker, or a real account.

Open `index.html` from GitHub, or download it and open it offline. Your practice account stays in that browser.

The CRT tool marks the latest Candle Range Theory setups, and the CRT coach quizzes Romeo's types 1 to 5. CRT chat asks about those setups. Real answers go through a private app, so the AI key is never in this page. On the public copy the chat says that it is available on the private desk. That app serves this same page and proxies chat to an OpenAI-compatible API (Venice by default).

The proxy reads `AI_API_KEY`, and optionally `AI_BASE_URL` and `AI_MODEL`, from the app's secrets. It does not read them from this repo.

Features include TradingView-style timeframes, drawing and measuring tools, zoom and pan, optional SMA/EMA/RSI, and a $10,000 paper-trading ticket with stop-loss, take-profit, and margin rules.
