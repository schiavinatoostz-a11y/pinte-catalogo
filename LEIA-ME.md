# Catálogo do Pinte por Números

Este repositório guarda os desenhos da Biblioteca do app. O app lê o arquivo `catalogo.json` toda vez que abre,
então desenho publicado aqui aparece no app sem precisar atualizar nada na Play Store.

- `index.html`: o site de administração (publicar, renomear, trocar categoria, apagar)
- `ia/`: a IA que desenha as linhas (modelo + motor). Precisa estar no repositório para a opção de linhas "IA" funcionar
- `core.js`: o mesmo código de conversão do app (se o app mudar a conversão, copie o `core.js` novo para cá também)
- `catalogo.json`: a lista de desenhos (o site cuida dele, não precisa editar à mão)
- `dados/`, `imagens/`, `miniaturas/`: criados automaticamente pelo site

O repositório precisa ser **público** (o app lê sem senha). O site só consegue publicar com o seu token.

## Configuração (uma vez só)

1. Crie um repositório **público** chamado exatamente `pinte-catalogo`.
2. Envie `index.html`, `core.js`, `catalogo.json` e este arquivo (Add file > Upload files > Commit changes).
3. Ative o site: **Settings > Pages**, em "Build and deployment" escolha **Deploy from a branch**, branch **main**, pasta **/ (root)**, e clique em **Save**.
   Em 1 ou 2 minutos o site fica em `https://SEU-USUARIO.github.io/pinte-catalogo/`.
4. Crie o token: acesse **github.com/settings/personal-access-tokens/new** (token "fine-grained"):
   - Nome: `catalogo-pinte`; validade: a que preferir (ex.: 1 ano)
   - Repository access: **Only select repositories** > `pinte-catalogo`
   - Permissions > Repository permissions > **Contents: Read and write**
   - Clique em **Generate token** e copie o código (começa com `github_pat_`).
5. Abra o site, em **Conexão com o GitHub** coloque usuário, repositório (`pinte-catalogo`) e o token, e clique em **Salvar e testar**.

O token fica salvo só no navegador onde você colocou. Não mande o token para ninguém. Se vazar, apague em github.com/settings/personal-access-tokens e crie outro.

## Publicar um desenho

1. **Escolher imagem**
2. Ajuste **Detalhe** e **Linhas** olhando a prévia (aba "Imagem original" para comparar)
3. Dê um **nome**, escolha a **categoria** (Animes, Heróis, Desenhos, Outros)
4. **Publicar no app**: o app mostra o desenho na próxima vez que abrir, com a etiqueta NOVO por 14 dias

Na lista de baixo dá para renomear, trocar de categoria e apagar (toque em Apagar e depois em Confirmar).
