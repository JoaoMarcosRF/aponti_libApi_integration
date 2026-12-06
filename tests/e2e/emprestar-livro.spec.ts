import { test, expect } from '@playwright/test';
import {
  autenticarLeitorNaTela,
  criarLivroViaApi,
  excluirEmprestimosDoLivroViaApi,
  excluirLivroViaApi,
  LivroCriado,
  obterTokenAdmin,
} from '../support/biblioteca.support';

test.describe('E2E - Empréstimo de Livro pela Tela (/livros/:id)', () => {
  let adminToken: string;
  let livroCriado: LivroCriado | undefined;

  test.beforeEach(async ({ request }) => {
    adminToken = await obterTokenAdmin(request);

    // Setup via API: cria um livro com apenas 1 exemplar para que fique indisponível após o empréstimo
    livroCriado = await criarLivroViaApi(
      request,
      {
        titulo: 'O Guarani',
        autor: 'José de Alencar',
        isbn: '9788500009992',
        anoPublicacao: 1857,
        quantidade: 1,
      },
      adminToken
    );
  });

  test.afterEach(async ({ request }) => {
    // Teardown na ordem obrigatória:
    // 1. Descobrir pela API e excluir o empréstimo criado pela tela (pois o teste não conhece o id dele)
    // 2. Excluir o livro criado no setup (só é permitido quando não há empréstimos ativos vinculados)
    if (livroCriado) {
      await excluirEmprestimosDoLivroViaApi(request, livroCriado.id, adminToken);
      await excluirLivroViaApi(request, livroCriado.id, adminToken);
      livroCriado = undefined;
    }
  });

  test('Deve emprestar um livro pela tela, exibir mensagem de sucesso e atualizar disponibilidade para indisponível', async ({
    page,
    request,
  }) => {
    await autenticarLeitorNaTela(page, request);
    await page.goto(`/livros/${livroCriado!.id}`);

    // Estado inicial do livro na tela
    await expect(page.getByTestId('livro-titulo')).toHaveText('O Guarani');
    await expect(page.getByTestId('livro-disponibilidade')).toHaveText('Disponível');
    await expect(page.getByTestId('livro-quantidade-disponivel')).toHaveText('1 de 1');

    // Ação: leitor clica no botão de emprestar
    await page.getByTestId('botao-emprestar').click();

    // Validações na tela após o empréstimo
    await expect(page.getByTestId('mensagem-sucesso')).toBeVisible();
    await expect(page.getByTestId('mensagem-sucesso')).toHaveText(
      'Empréstimo realizado com sucesso'
    );
    await expect(page.getByTestId('livro-disponibilidade')).toHaveText('Indisponível');
    await expect(page.getByTestId('livro-quantidade-disponivel')).toHaveText('0 de 1');
  });
});
