import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "@/App";

describe("IncidentIQ Frontend", () => {
  it("renders sidebar navigation and overview dashboard", async () => {
    render(<App />);
    expect(screen.getByText("IncidentIQ")).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("Incidents")).toBeInTheDocument();
    expect(screen.getByText("AI Investigation")).toBeInTheDocument();
    expect(screen.getByText("Memory Center")).toBeInTheDocument();
    expect(screen.getByText("Runbooks")).toBeInTheDocument();
    expect(screen.getByText("Analytics")).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Operations Command Center")).toBeInTheDocument();
    });
  });

  it("navigates to Incidents page and opens Report Incident modal", async () => {
    render(<App />);
    fireEvent.click(screen.getByText("Incidents"));
    await waitFor(() => {
      expect(screen.getByText("Report Incident")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Report Incident"));
    expect(screen.getByText("Report New Incident")).toBeInTheDocument();
  });

  it("navigates to Memory Center and displays offline/setup state honestly", async () => {
    render(<App />);
    fireEvent.click(screen.getByText("Memory Center"));
    await waitFor(() => {
      expect(screen.getAllByText("Hindsight Memory Center").length).toBeGreaterThan(0);
      expect(screen.getByText("Hindsight Service Not Connected")).toBeInTheDocument();
    });
  });
});
