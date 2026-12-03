engine, err := bree.Open(rules.Rules)
if err != nil {
	log.Fatal(err)
}
defer engine.Close()

d, err := rules.FreeShipping.Decide(engine, rules.FreeShippingInput{
	OrderTotalCents: 8000,
	Country:         rules.FreeShippingCountryCA,
})
if err != nil {
	log.Fatal(err)
}
fmt.Println("free shipping:", d.Output.Free)
