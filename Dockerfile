# Starts the ClipsDoneForYou MCP server over stdio.
# The server must start cleanly with no secrets set (CDFY_API_KEY is
# optional at boot; register_agent works without it).
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY README.md LICENSE ./

CMD ["node", "src/index.js"]
