import { APIRequestContext, Page } from '@playwright/test';
import { AuthPage } from '../helpers/AuthPage';
import { EmprestimosPage } from '../helpers/EmprestimosPage';
import { LivroPayload, LivrosPage } from '../helpers/LivrosPage';

export interface LivroCriado extends LivroPayload {
  id: number;
  quantidadeDisponivel: number;
  disponivel: boolean;
}

export interface EmprestimoResumo {
  id: number;
  usuarioId: number;
  livroId: number;
  status: string;
}

/**
 * Autentica como administrador via API e retorna o token JWT.
 */
export async function obterTokenAdmin(request: APIRequestContext): Promise<string> {
  const authPage = new AuthPage(request);
  return authPage.loginAsAdmin();
}

/**
 * Faz login como leitor via API e injeta token + usuário no localStorage
 * antes de navegar para as páginas autenticadas da aplicação.
 */
export async function autenticarLeitorNaTela(
  page: Page,
  request: APIRequestContext
): Promise<string> {
  const authPage = new AuthPage(request);
  const loginResponse = await authPage.login({
    email: 'leitor@biblioteca.com',
    senha: 'Leitor@123',
  });

  if (loginResponse.status() !== 200) {
    throw new Error(`Falha ao autenticar leitor: status ${loginResponse.status()}`);
  }

  const { token, usuario } = await loginResponse.json();

  await page.addInitScript(
    ([t, u]) => {
      localStorage.setItem('token', t);
      localStorage.setItem('usuario', JSON.stringify(u));
    },
    [token, usuario] as const
  );

  return token;
}

/**
 * Cria um livro pela API usando credenciais de administrador (setup).
 */
export async function criarLivroViaApi(
  request: APIRequestContext,
  dados: LivroPayload,
  adminToken?: string
): Promise<LivroCriado> {
  const token = adminToken ?? (await obterTokenAdmin(request));
  const livrosPage = new LivrosPage(request);

  const response = await livrosPage.cadastrar(dados, token);
  if (response.status() !== 201) {
    const corpo = await response.text();
    throw new Error(
      `Falha ao criar livro no setup (status ${response.status()}): ${corpo}`
    );
  }

  return response.json();
}

/**
 * Exclui um livro pela API como administrador (teardown).
 */
export async function excluirLivroViaApi(
  request: APIRequestContext,
  livroId: number,
  adminToken?: string
): Promise<void> {
  const token = adminToken ?? (await obterTokenAdmin(request));
  const livrosPage = new LivrosPage(request);

  const response = await livrosPage.excluir(livroId, token);
  if (response.status() !== 204 && response.status() !== 404) {
    const corpo = await response.text();
    throw new Error(
      `Falha ao excluir livro ${livroId} no teardown (status ${response.status()}): ${corpo}`
    );
  }
}

/**
 * Busca todos os empréstimos associados a um livro específico (como admin)
 * e os exclui antes de apagar o livro, respeitando a ordem segura de teardown:
 * empréstimos -> livro.
 */
export async function excluirEmprestimosDoLivroViaApi(
  request: APIRequestContext,
  livroId: number,
  adminToken?: string
): Promise<void> {
  const token = adminToken ?? (await obterTokenAdmin(request));
  const emprestimosPage = new EmprestimosPage(request);

  const listarResponse = await emprestimosPage.listar(token);
  if (listarResponse.status() !== 200) {
    const corpo = await listarResponse.text();
    throw new Error(
      `Falha ao listar empréstimos no teardown (status ${listarResponse.status()}): ${corpo}`
    );
  }

  const emprestimos: EmprestimoResumo[] = await listarResponse.json();
  const emprestimosDoLivro = emprestimos.filter((e) => e.livroId === livroId);

  for (const emprestimo of emprestimosDoLivro) {
    const deleteResponse = await emprestimosPage.excluir(emprestimo.id, token);
    if (deleteResponse.status() !== 204 && deleteResponse.status() !== 404) {
      const corpo = await deleteResponse.text();
      throw new Error(
        `Falha ao excluir empréstimo ${emprestimo.id} no teardown (status ${deleteResponse.status()}): ${corpo}`
      );
    }
  }
}
