---
description: Atualiza o SHARINGAN para uma versão nova sem perder o que o cliente mudou
---

Atualize o SHARINGAN com o zip ou a pasta que a pessoa indicar ($ARGUMENTS). Fale curto, em PT-BR simples.

1. Rode `node scripts/atualizar.ts "<zip ou pasta>"`. Ele troca só os arquivos de programa e nunca mexe em projetos,
   moldes criados, configurações ou chaves.
2. Se ele listar PERSONALIZADOS, leia `.sharingan/mesclar.json`. Para cada item:
   - compare `original` (a versão de onde a pessoa partiu) com `cliente` (a dela): isso é exatamente o que ela mudou;
   - reaplique essas mudanças no `novo` (que já está no lugar), sem desfazer nada da versão nova;
   - `original` nulo: compare `cliente` com `novo` e use o bom senso (o que só existe na dela é personalização);
   - conflito real: mantenha a função nova E o comportamento que ela queria; se não der, fique com a nova e anote.
3. Teste: `npx vitest run` e `npx tsc --noEmit` (os erros que já existiam antes não contam).
4. Diga em 2 linhas: "Atualizado para a versão X. Mantive as suas mudanças em: <arquivos>." e o que não deu, se houver.
