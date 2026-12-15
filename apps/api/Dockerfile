FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY apps/api/package.json ./apps/api/
RUN npm install --workspace=apps/api --omit=dev
COPY apps/api ./apps/api
COPY data ./data
EXPOSE 4000
CMD ["npm", "--workspace=apps/api", "run", "start"]
