#!/usr/bin/env bash
# Gera o APK sem Android Studio. Funciona no Ubuntu com:
#   sudo apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk
# A chave de assinatura fica fora do projeto. Guarde-a: sem ela não dá para atualizar o aplicativo.
# A chave da casa (a do endereço particular) também entra só na hora de gerar.
# Uso: CHAVE=/caminho/chave.jks SENHA=... CASA=... ./gerar.sh
set -euo pipefail
cd "$(dirname "$0")"

ANDROID=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf saida && mkdir -p saida/classes saida/gerado saida/recursos/values
printf '<resources><string name="chave_da_casa" translatable="false">%s</string></resources>\n' "$CASA" \
  > saida/recursos/values/chave.xml

# 1. Textos, cores e ícones
aapt package -f -m --auto-add-overlay -J saida/gerado -M AndroidManifest.xml -S saida/recursos -S recursos -I "$ANDROID"

# 2. Código Java, convertido para o formato do Android
javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp "$ANDROID" -d saida/classes \
  $(find fonte saida/gerado -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=saida/classes.dex saida/classes

# 3. Pacote, alinhamento e assinatura
aapt package -f --auto-add-overlay -0 arsc -M AndroidManifest.xml -S saida/recursos -S recursos -I "$ANDROID" -F saida/bruto.apk
(cd saida && aapt add bruto.apk classes.dex > /dev/null)
zipalign -f -p 4 saida/bruto.apk saida/alinhado.apk
apksigner sign --ks "$CHAVE" --ks-pass env:SENHA --min-sdk-version 24 \
  --out saida/organiza-financas.apk saida/alinhado.apk
apksigner verify --verbose saida/organiza-financas.apk | head -5
