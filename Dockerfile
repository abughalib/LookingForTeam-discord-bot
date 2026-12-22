FROM node:26-slim

WORKDIR /usr/app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

RUN npx prisma generate && npm run build

CMD ["node", "dist/index.js"]
