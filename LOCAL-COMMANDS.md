# Быстрые команды проекта

Выполняй команды PowerShell из корневой папки репозитория.

## Запуск всего приложения

    powershell -ExecutionPolicy Bypass -File .\Start-Notebook.ps1

Или напрямую через Docker Compose:

    docker compose up --build -d

Приложение открывается по адресу http://localhost:8080.

## Пересборка backend и worker

    docker compose up -d --build backend worker

## Логи

    docker compose logs -f backend
    docker compose logs -f worker

В локальном mock-режиме код подтверждения почты для регистрации и сброса пароля виден в логах backend.

## Проверка и остановка

    powershell -ExecutionPolicy Bypass -File .\scripts\Check-Stack.ps1
    powershell -ExecutionPolicy Bypass -File .\Stop-Notebook.ps1

Остановка контейнеров сохраняет данные в Docker volumes.
