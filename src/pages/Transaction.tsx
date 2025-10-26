import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import Layout from "@/components/Layout";

interface Client {
  id: string;
  nom: string;
}

interface Transaction {
  id: string;
  date: string;
  brioches_livrees: number;
  galettes_livrees: number;
  brioches_remplacees: number;
  galettes_remplacees: number;
  reste_brioches: number;
  reste_galettes: number;
  brioches_payees: number;
  galettes_payees: number;
  type: "livraison" | "paiement";
  client: { nom: string };
}

export default function Payments() {
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("all");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [payBrioches, setPayBrioches] = useState<number>(0);
  const [payGalettes, setPayGalettes] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchClients();
  }, []);

  useEffect(() => {
    if (selectedClient) fetchTransactions();
  }, [selectedClient]);

  const fetchClients = async () => {
    const { data, error } = await supabase
      .from("clients")
      .select("id, nom")
      .order("nom");
    if (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les clients"
      });
    } else setClients(data || []);
  };

  const fetchTransactions = async () => {
    let query = supabase
      .from("transactions")
      .select("*, client:clients(nom)")
      .order("date", { ascending: false }); // du plus récent au plus ancien

    if (selectedClient !== "all") query = query.eq("client_id", selectedClient);
    const { data, error } = await query;
    if (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les transactions"
      });
    } else setTransactions(data || []);
  };

  const calculateTotalPay = () => {
    const briochePrice = 400;
    const galettePrice = 250;
    return payBrioches * briochePrice + payGalettes * galettePrice;
  };

  const handlePayment = async () => {
    if (
      !selectedClient ||
      selectedClient === "all" ||
      (payBrioches === 0 && payGalettes === 0)
    ) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description:
          "Veuillez sélectionner un client et indiquer au moins une quantité à payer."
      });
      return;
    }

    setLoading(true);
    try {
      let remainingBrioches = payBrioches;
      let remainingGalettes = payGalettes;

      // 🔹 On traite du plus ancien au plus récent
      const orderedTx = [...transactions].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );

      for (let tx of orderedTx) {
        const nonPayBrioches =
          tx.brioches_livrees +
          tx.brioches_remplacees +
          tx.reste_brioches -
          (tx.brioches_payees || 0);
        const nonPayGalettes =
          tx.galettes_livrees +
          tx.galettes_remplacees +
          tx.reste_galettes -
          (tx.galettes_payees || 0);

        const payNowB = Math.min(nonPayBrioches, remainingBrioches);
        const payNowG = Math.min(nonPayGalettes, remainingGalettes);

        if (payNowB > 0 || payNowG > 0) {
          await supabase
            .from("transactions")
            .update({
              brioches_payees: (tx.brioches_payees || 0) + payNowB,
              galettes_payees: (tx.galettes_payees || 0) + payNowG
            })
            .eq("id", tx.id);
        }

        remainingBrioches -= payNowB;
        remainingGalettes -= payNowG;

        if (remainingBrioches <= 0 && remainingGalettes <= 0) break;
      }

      await supabase.from("payments").insert({
        client_id: selectedClient,
        brioche_payee: payBrioches,
        galette_payee: payGalettes,
        montant: calculateTotalPay()
      });

      toast({
        title: "Paiement enregistré",
        description: `Montant: ${calculateTotalPay()} Ar`
      });
      setPayBrioches(0);
      setPayGalettes(0);
      fetchTransactions();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description:
          err instanceof Error ? err.message : "Erreur lors du paiement"
      });
    } finally {
      setLoading(false);
    }
  };

  const getNonPay = (tx: Transaction) => ({
    brioche:
      tx.brioches_livrees +
      tx.brioches_remplacees +
      tx.reste_brioches -
      (tx.brioches_payees || 0),
    galette:
      tx.galettes_livrees +
      tx.galettes_remplacees +
      tx.reste_galettes -
      (tx.galettes_payees || 0)
  });

  // 🔹 Récapitulatif global
  const totals = useMemo(() => {
    const briochePrice = 400;
    const galettePrice = 250;

    let totalVendableB = 0;
    let totalVendableG = 0;
    let totalPayeeB = 0;
    let totalPayeeG = 0;
    let totalNonPayB = 0;
    let totalNonPayG = 0;

    for (const tx of transactions) {
      const vendableB =
        tx.brioches_livrees + tx.brioches_remplacees + tx.reste_brioches;
      const vendableG =
        tx.galettes_livrees + tx.galettes_remplacees + tx.reste_galettes;
      const payeeB = tx.brioches_payees || 0;
      const payeeG = tx.galettes_payees || 0;
      const nonPay = getNonPay(tx);

      totalVendableB += vendableB;
      totalVendableG += vendableG;
      totalPayeeB += payeeB;
      totalPayeeG += payeeG;
      totalNonPayB += nonPay.brioche;
      totalNonPayG += nonPay.galette;
    }

    return {
      vendable: { brioche: totalVendableB, galette: totalVendableG },
      payee: { brioche: totalPayeeB, galette: totalPayeeG },
      nonPay: { brioche: totalNonPayB, galette: totalNonPayG },
      montantNonPay:
        totalNonPayB * briochePrice + totalNonPayG * galettePrice
    };
  }, [transactions]);

  return (
    <Layout userRole="gerant">
      <div className="max-w-3xl mx-auto space-y-6 pb-20">
        <h1 className="text-2xl font-bold">Paiements</h1>

        {/* 🔹 Récapitulatif global */}
        <Card className="p-4">
          <h2 className="font-semibold mb-2">Résumé global</h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              {/* <p>🟤 Brioches vendables : {totals.vendable.brioche}</p> */}
              <p>🟢 Payées : {totals.payee.brioche}</p>
              <p>🔴 Non payées : {totals.nonPay.brioche}</p>
            </div>
            <div>
              {/* <p>🟤 Galettes vendables : {totals.vendable.galette}</p> */}
              <p>🟢 Payées : {totals.payee.galette}</p>
              <p>🔴 Non payées : {totals.nonPay.galette}</p>
            </div>
          </div>
          <p className="font-bold mt-2">
            Montant non payé : {totals.montantNonPay.toLocaleString()} Ar
          </p>
        </Card>

        {/* 🔹 Filtres */}
        <div className="space-y-4">
          <Label>Client</Label>
          <Select value={selectedClient} onValueChange={setSelectedClient}>
            <SelectTrigger>
              <SelectValue placeholder="Sélectionner un client" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les clients</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nom}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Brioches à payer</Label>
              <Input
                type="number"
                min={0}
                value={payBrioches}
                onChange={(e) => setPayBrioches(Number(e.target.value))}
              />
            </div>
            <div>
              <Label>Galettes à payer</Label>
              <Input
                type="number"
                min={0}
                value={payGalettes}
                onChange={(e) => setPayGalettes(Number(e.target.value))}
              />
            </div>
          </div>

          <Button onClick={handlePayment} disabled={loading} className="w-full">
            {loading ? "Enregistrement..." : `Payer ${calculateTotalPay()} Ar`}
          </Button>
        </div>

        {/* 🔹 Liste des transactions */}
        <div className="space-y-4">
          {transactions.map((tx) => {
            const nonPay = getNonPay(tx);
            const vendable =
              tx.brioches_livrees +
              tx.brioches_remplacees +
              tx.reste_brioches;

            return (
              <Card key={tx.id}>
                <CardContent>
                  <div className="flex justify-between items-center">
                    <p className="font-semibold">{tx.client.nom}</p>
                    <Badge>
                      {tx.type === "livraison" ? "Livraison" : "Paiement"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {new Date(tx.date).toLocaleString()}
                  </p>
                  {tx.type === "livraison" && (
                    <div className="grid grid-cols-3 gap-4 pt-2">
                      <div>
                        <p>Brioches livrées</p>
                        <p>{tx.brioches_livrees}</p>
                        <p className="text-sm text-warning">
                          Non payées: {nonPay.brioche}
                        </p>
                        <p className="text-sm text-green-600">
                          Payées: {tx.brioches_payees}
                        </p>
                        <p className="text-sm text-gray-500">
                          Vendables: {vendable}
                        </p>
                      </div>
                      <div>
                        <p>Galettes livrées</p>
                        <p>{tx.galettes_livrees}</p>
                        <p className="text-sm text-warning">
                          Non payées: {nonPay.galette}
                        </p>
                        <p className="text-sm text-green-600">
                          Payées: {tx.galettes_payees}
                        </p>
                        <p className="text-sm text-gray-500">
                          Vendables:{" "}
                          {tx.galettes_livrees +
                            tx.galettes_remplacees +
                            tx.reste_galettes}
                        </p>
                      </div>
                      <div>
                        <p>Remplacées</p>
                        <p>B: {tx.brioches_remplacees}</p>
                        <p>G: {tx.galettes_remplacees}</p>
                        <p>
                          Restes: {tx.reste_brioches}/{tx.reste_galettes}
                        </p>
                      </div>
                    </div>
                  )}
                  {tx.type === "paiement" && (
                    <p className="text-green-600 font-bold">
                      {tx.brioches_payees * 400 +
                        tx.galettes_payees * 250}{" "}
                      Ar payé
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </Layout>
  );
}
