package br.com.organizafinancas;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Mostra o site em tela cheia e repassa a ele os comprovantes compartilhados. */
public class Principal extends Activity {

    private static final int TAMANHO_MAXIMO = 4000;

    private WebView pagina;
    private String endereco; // o site
    private String painel;   // o site com a chave da casa, que abre direto

    @Override
    protected void onCreate(Bundle guardado) {
        super.onCreate(guardado);
        endereco = getString(R.string.endereco);
        painel = endereco + "casa/" + getString(R.string.chave_da_casa) + "/";

        pagina = new WebView(this);
        pagina.setBackgroundColor(Color.parseColor("#121212"));
        pagina.setWebViewClient(new Navegacao());

        WebSettings ajustes = pagina.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true);
        ajustes.setAllowFileAccess(false);
        ajustes.setAllowContentAccess(false);

        setContentView(pagina);
        pagina.loadUrl(painel + textoCompartilhado(getIntent()));
    }

    /** O aplicativo já estava aberto e recebeu um comprovante. */
    @Override
    protected void onNewIntent(Intent pedido) {
        super.onNewIntent(pedido);
        String texto = textoCompartilhado(pedido);
        if (!texto.isEmpty()) pagina.loadUrl(painel + texto);
    }

    private String textoCompartilhado(Intent pedido) {
        if (pedido == null || !Intent.ACTION_SEND.equals(pedido.getAction())) return "";
        String texto = pedido.getStringExtra(Intent.EXTRA_TEXT);
        if (texto == null) return "";
        if (texto.length() > TAMANHO_MAXIMO) texto = texto.substring(0, TAMANHO_MAXIMO);
        return "#anotar=" + Uri.encode(texto);
    }

    /** O botão Voltar percorre as telas do site antes de fechar. */
    @Override
    public void onBackPressed() {
        if (pagina.canGoBack()) pagina.goBack();
        else super.onBackPressed();
    }

    /** Garante que o login fique gravado ao sair do aplicativo. */
    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    private class Navegacao extends WebViewClient {

        /** Só o nosso site abre aqui dentro. O resto vai para o navegador. */
        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView origem, String destino) {
            if (destino.startsWith(endereco)) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(destino)));
            } catch (ActivityNotFoundException semAplicativo) {
                // Nenhum aplicativo abre esse link: fica onde está
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView origem, WebResourceRequest pedido, WebResourceError erro) {
            if (!pedido.isForMainFrame()) return;
            String aviso = "<meta name='viewport' content='width=device-width'>"
                    + "<body style='background:#121212;color:#fff;font:18px sans-serif;padding:80px 28px'>"
                    + "<h2>Sem conexão</h2><p>Confira a internet e toque abaixo.</p>"
                    + "<p><a style='color:#1ed760' href='" + painel + "'>Tentar de novo</a></p>";
            origem.loadDataWithBaseURL(endereco, aviso, "text/html", "UTF-8", painel);
        }
    }
}
