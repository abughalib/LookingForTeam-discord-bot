FROM node:24-slim

WORKDIR /usr/app

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .

RUN npx prisma generate && npm run build

CMD ["node", "dist/index.js"]
