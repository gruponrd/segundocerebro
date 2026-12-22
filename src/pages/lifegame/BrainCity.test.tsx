import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { BrainCity } from "./BrainCity";
import { SECTIONS } from "@/app/navigation";

const regions = [
  { day: 7, name: "Primeira", effect: "Efeito um", district: "Distrito um" },
  { day: 14, name: "Segunda", effect: "Efeito dois", district: "Distrito dois" },
  { day: 21, name: "Terceira", effect: "Efeito três", district: "Distrito três" },
];
afterEach(cleanup);

it("acende os distritos alcançados, põe o próximo em obra e deixa os outros na planta", () => {
  render(<BrainCity regions={regions} days={13} />);
  expect(screen.getByRole("button", { name: /Primeira.*Desbloqueado/ })).toHaveClass("is-lit");
  const next = screen.getByRole("button", { name: /Segunda.*falta 1 dia$/ });
  expect(next).toHaveClass("is-building");
  expect(next).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: /Terceira/ })).toHaveClass("is-planned");
  expect(screen.getByText("Efeito dois")).toBeInTheDocument();
});
it("mostra o distrito escolhido", () => {
  render(<BrainCity regions={regions} days={13} />);
  fireEvent.click(screen.getByRole("button", { name: /Terceira/ }));
  expect(screen.getByText("Efeito três")).toBeInTheDocument();
  expect(screen.getByText("Distrito três")).toBeInTheDocument();
});
it("abre com a cidade inteira acesa quando todos os distritos foram alcançados", () => {
  render(<BrainCity regions={regions} days={400} />);
  for (const button of screen.getAllByRole("button")) expect(button).toHaveClass("is-lit");
  expect(screen.getByText("Efeito três")).toBeInTheDocument();
});
it("a Jornada e a Trilha são abas da mesma seção", () => {
  expect(SECTIONS.find(section => section.id === "lifegame")?.tabs?.map(tab => tab.path)).toEqual(["/lifegame/jornada", "/lifegame/trilha"]);
});
