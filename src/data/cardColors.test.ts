import { describe, expect, it } from "vitest";
import { cardColorFor, cardColorId, issuerColorId } from "./cardColors";

describe("cor do banco pelo nome do cartão", () => {
  it("reconhece bancos conhecidos sem depender de acento ou maiúsculas", () => {
    expect(issuerColorId("Nubank Ultravioleta")).toBe("bank-nubank");
    expect(issuerColorId("Itaú Click")).toBe("bank-itau");
    expect(issuerColorId("SANTANDER SX")).toBe("#EC0000");
    expect(issuerColorId("Cartão Mercado Pago")).toBe("#009EE3");
  });
  it("não confunde palavras parecidas", () => {
    expect(issuerColorId("Internacional")).toBeNull();
    expect(issuerColorId("Brastemp")).toBeNull();
  });
  it("só substitui a cor quando o cartão está como Outro", () => {
    expect(cardColorId({ color: "bank-other", name: "Bradesco" })).toBe("#CC092F");
    expect(cardColorId({ color: "#123456", name: "Bradesco" })).toBe("#123456");
    expect(cardColorId({ color: "bank-other", name: "Loja X" })).toBe("bank-other");
    expect(cardColorFor({ color: "bank-other", name: "Inter Black" }).hex).toBe("#FF7A00");
  });
});
