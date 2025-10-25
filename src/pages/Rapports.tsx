import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import Layout from "@/components/Layout";
import { format } from "date-fns";

interface Transaction {
  id: string;
  date: string;
  client: { nom: string };
  type: "livraison" | "paiement";
  brioches_livrees: number;
  galettes_livrees: number;
  brioches_remplacees: number;
  galettes_remplacees: number;
  montant_paye: number;
}

interface Client {
  id: string;
  nom: string;
}

export default function Rapports() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("all");
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    fetchClients();
    fetchTransactions();
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [selectedClient, dateDebut, dateFin]);

  const fetchClients = async () => {
    const { data, error } = await supabase
      .from("clients")
      .select("id, nom")
      .order("nom");

    if (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les clients",
      });
    } else {
      setClients(data || []);
    }
  };

  const fetchTransactions = async () => {
    let query = supabase
      .from("transactions")
      .select("*, client:clients(nom)")
      .order("date", { ascending: false });

    if (selectedClient !== "all") {
      query = query.eq("client_id", selectedClient);
    }

    if (dateDebut) {
      query = query.gte("date", dateDebut);
    }

    if (dateFin) {
      query = query.lte("date", dateFin);
    }

    const { data, error } = await query;

    if (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de charger les transactions",
      });
    } else {
      setTransactions(data || []);
    }
  };

  const getTypeBadge = (type: string) => {
    return type === "livraison" ? (
      <Badge variant="outline">Livraison</Badge>
    ) : (
      <Badge className="bg-success text-success-foreground">Paiement</Badge>
    );
  };

  return (
    <Layout userRole="gerant">
      <div className="space-y-6 pb-20">
        <h1 className="text-2xl font-bold">Rapport Détaillé</h1>

        <Card className="shadow">
          <CardHeader>
            <CardTitle>Filtres</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="client">Client</Label>
              <Select value={selectedClient} onValueChange={setSelectedClient}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les clients</SelectItem>
                  {clients.map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.nom}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="dateDebut">Date début</Label>
                <Input
                  id="dateDebut"
                  type="date"
                  value={dateDebut}
                  onChange={(e) => setDateDebut(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dateFin">Date fin</Label>
                <Input
                  id="dateFin"
                  type="date"
                  value={dateFin}
                  onChange={(e) => setDateFin(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {transactions.map((transaction) => (
            <Card key={transaction.id} className="shadow">
              <CardContent className="pt-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{transaction.client.nom}</p>
                    {getTypeBadge(transaction.type)}
                  </div>
                  
                  <p className="text-sm text-muted-foreground">
                    {format(new Date(transaction.date), "dd/MM/yyyy HH:mm")}
                  </p>

                  {transaction.type === "livraison" ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">Brioches livrées</p>
                          <p className="font-semibold">{transaction.brioches_livrees}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Galettes livrées</p>
                          <p className="font-semibold">{transaction.galettes_livrees}</p>
                        </div>
                      </div>
                      {(transaction.brioches_remplacees > 0 || transaction.galettes_remplacees > 0) && (
                        <div className="grid grid-cols-2 gap-4 text-sm pt-2 border-t">
                          <div>
                            <p className="text-muted-foreground">Brioches remplacées</p>
                            <p className="font-semibold text-warning">{transaction.brioches_remplacees}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Galettes remplacées</p>
                            <p className="font-semibold text-warning">{transaction.galettes_remplacees}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm text-muted-foreground">Montant payé</p>
                      <p className="text-xl font-bold text-success">
                        {transaction.montant_paye.toLocaleString()} Ar
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </Layout>
  );
}
