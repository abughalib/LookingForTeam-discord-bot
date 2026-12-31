FROM node:26-slim

WORKDIR /usr/app

COPY package.json package-lock.json ./
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && npm ci \
  && apt-get purge -y --auto-remove python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY . .

RUN npx prisma generate && npm run build

CMD ["node", "dist/index.js"]
