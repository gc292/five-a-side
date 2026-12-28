FROM php:8.2-cli
RUN docker-php-ext-install pdo_mysql
RUN apt-get update && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev \
    && docker-php-ext-configure gd --with-jpeg && docker-php-ext-install -j2 gd \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY private private/
COPY public public/
COPY tools/local-config.php tools/
ENV FOOTBALL_CONFIG=/app/tools/local-config.php FOOTBALL_PRIVATE_DIR=/app/private
CMD ["sh", "-ec", "php private/install.php && exec php -S 0.0.0.0:8080 -t public"]
