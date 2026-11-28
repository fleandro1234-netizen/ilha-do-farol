@echo off
rem Ilha do Farol V2: servidor local na porta 8830 com a raiz do repositorio (sem cache no navegador).
rem App em http://localhost:8830/ilha/  -  testes de aceite em http://localhost:8830/testes/aceite/aceite.html
cd /d "%~dp0"
if /i not "%~1"=="--sem-navegador" start "" http://localhost:8830/ilha/
py -3 -I ferramentas\servidor.py 8830
