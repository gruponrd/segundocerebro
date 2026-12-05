import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/hooks/use-theme", () => ({ useTheme: () => ({ theme: "dark" }) }));
vi.mock("recharts", async (original) => ({ ...await original<typeof import("recharts")>(), ResponsiveContainer: () => null }));
import { BankCard } from "./BankCard";
import { ReorderControls } from "./ReorderControls";
import type { Bank } from "@/data/financialData";
afterEach(cleanup);
const bank: Bank = { id: "test", name: "Cartão azul", color: "bank-other", glowClass: "", limitTotal: 1000, limitUsed: 0, debtFinal: 0, status: "pendente", installments: [] };
describe("correções de interação do dashboard", () => {
  it("abre detalhes do cartão por botão sem acionar edição ou troca de status", () => {
    const open = vi.fn(), update = vi.fn();
    render(<BankCard bank={bank} index={0} onClick={open} onUpdateBank={update} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver detalhes do cartão Cartão azul" }));
    expect(open).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Editar nome do cartão Cartão azul" }));
    expect(screen.getByLabelText("Nome do cartão")).toBeInTheDocument();
    expect(open).toHaveBeenCalledOnce();
  });
  it("oferece alternativa ao arraste e bloqueia ultrapassar as extremidades", () => {
    const move = vi.fn();
    render(<ReorderControls label="seção Fluxo" index={0} total={3} onMove={move} />);
    expect(screen.getByRole("button", { name: "Mover seção Fluxo para cima" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Mover seção Fluxo para baixo" }));
    expect(move).toHaveBeenCalledExactlyOnceWith(1);
  });
});
