# Casa

Aplicação para a casa: receitas, ementa semanal, compras, tarefas e validades. É um site estático (`docs/`) que lê e escreve numa folha de cálculo Google privada, através de um script (`apps-script/Code.gs`).

**Este repositório é público.** Nunca guardar aqui o endereço do script, a palavra-passe, receitas ou outros dados da casa.

## 1. Folha e script

Fazer num PC, com a conta Google que vai ser dona da folha.

1. Criar uma folha de cálculo vazia em <https://sheets.new> e dar-lhe um nome.
2. Abrir **Extensões > Apps Script**. Apagar o que lá estiver, colar todo o conteúdo de `apps-script/Code.gs` e guardar.
3. Voltar à folha e recarregar a página. Passados alguns segundos aparece o menu **Casa**.
4. Escolher **Casa > 1. Preparar folha**. Na primeira vez, a Google pede autorização. Pode avisar que a aplicação não foi validada, porque o script é teu: escolher **Avançadas** e continuar. Se os separadores não aparecerem, repetir este passo.
5. Escolher **Casa > 2. Definir palavra-passe**, com pelo menos 12 caracteres. Usar uma que não sirva para mais nada, porque fica guardada em texto simples nas definições do script.
6. No Apps Script, escolher **Implementar > Nova implementação**, e na roda dentada **Aplicação Web**. Em **Executar como**, escolher *Eu*. Em **Quem tem acesso**, escolher *Qualquer pessoa*.
7. Copiar o endereço da aplicação Web, que termina em `/exec`.

"Qualquer pessoa" significa que o endereço responde sem conta Google. O que protege os dados é a palavra-passe. O script só tem acesso a esta folha.

## 2. Site

Em **Settings > Pages**, escolher **Deploy from a branch**, o ramo `main` e a pasta `/docs`.

## 3. Cada dispositivo

1. Abrir o site, ir a **Definições > Ligar a uma folha**, colar o endereço e escrever a palavra-passe.
2. Para instalar: no telemóvel, **Adicionar ao ecrã principal**; no PC, o ícone de instalação na barra de endereço.
3. Em **Definições** há uma ligação que já leva o endereço preenchido, para usar no dispositivo seguinte.

## Atualizar o script

Colar o código novo e escolher **Implementar > Gerir implementações > Editar > Nova versão**. Assim o endereço mantém-se.

## Importar receitas

O formato está em `docs/formato-receitas.txt`.
