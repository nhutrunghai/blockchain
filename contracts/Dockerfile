FROM node:20

WORKDIR /app

COPY package*.json ./
RUN npm ci
RUN npm install --no-save --include=optional @nomicfoundation/edr-linux-x64-gnu@0.26.0

COPY . .

RUN npm run compile

EXPOSE 8545

CMD ["npm", "run", "node", "--", "--hostname", "0.0.0.0"]
