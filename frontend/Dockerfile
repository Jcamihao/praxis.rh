# Front Angular servido pelo nginx (landing fora da imagem por enquanto: faltam os links do Google Forms). Imagem de DESENVOLVIMENTO LOCAL e de producao.
# CONTEXTO NA RAIZ do repositorio: docker build -f frontend/Dockerfile .

FROM node:22-bookworm-slim AS build-app
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npx ng build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/nginx/ /etc/nginx/snippets/
COPY --from=build-app /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
