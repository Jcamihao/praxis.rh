# Front Angular + landing servidos pelo nginx. Imagem de DESENVOLVIMENTO LOCAL e de producao.
# CONTEXTO NA RAIZ do repositorio: docker build -f frontend/Dockerfile .

FROM node:22-bookworm-slim AS build-app
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npx ng build

FROM node:22-bookworm-slim AS build-landing
WORKDIR /landing
COPY landing/package.json landing/package-lock.json ./
RUN npm ci
COPY landing/ ./
RUN npx ng build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/nginx/ /etc/nginx/snippets/
COPY --from=build-app /app/dist/frontend/browser /usr/share/nginx/html
COPY --from=build-landing /landing/dist/landing/browser /usr/share/nginx/landing
EXPOSE 80
