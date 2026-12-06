import { test, expect } from '@playwright/test';
import {
  autenticarLeitorNaTela,
  criarLivroViaApi,
  excluirLivroViaApi,
  LivroCriado,
  obterTokenAdmin,
} from '../support/biblioteca.support';

test.describe('E2E - Listagem de Livros (/livros)', () => {
  let adminToken: string;
  let livroCriado: LivroCriado | undefined;

  test.beforeEach(async ({ request }) => {
    adminToken = await obterTokenAdmin(request);

    // Setup via API com ISBN fixo: sem teardown no afterEach, a 2ª execução falharia com 409 (ISBN já cadastrado)
    livroCriado = await criarLivroViaApi(
      request,
      {
        titulo: 'A Moreninha',
        autor: 'Joaquim Manuel de Macedo',
        isbn: '9788500009991',
        anoPublicacao: 1844,
        quantidade: 2,
      },
      adminToken
    );
  });

  test.afterEach(async ({ request }) => {
    // Teardown: apaga o livro criado no setup usando a função da pasta support
    if (livroCriado) {
      await excluirLivroViaApi(request, livroCriado.id, adminToken);
      livroCriado = undefined;
    }
  });

  test('Deve exibir na listagem o livro cadastrado previamente via API como disponível', async ({
    page,
    request,
  }) => {
    await autenticarLeitorNaTela(page, request);
    await page.goto('/livros');

    const id = livroCriado!.id;
    await expect(page.getByTestId(`livro-linha-${id}`)).toBeVisible();
    await expect(page.getByTestId(`livro-titulo-${id}`)).toHaveText('A Moreninha');
    await expect(page.getByTestId(`livro-autor-${id}`)).toHaveText('Joaquim Manuel de Macedo');
    await expect(page.getByTestId(`livro-disponibilidade-${id}`)).toHaveText('Disponível');
  });
});
